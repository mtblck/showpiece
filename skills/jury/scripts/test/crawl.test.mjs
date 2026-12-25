import { test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { execFile } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fetchPage, folderOf, htmlHrefs, pageLinks, pickPages, scopeFor } from '../crawl.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const a = (...hrefs) => `<!doctype html><title>x</title>${hrefs.map((h) => `<a href="${h}">x</a>`).join('')}`

// pages: path to HTML, or null for a URL that never answers.
async function site(pages, run) {
  const server = http.createServer((req, res) => {
    const body = pages[new URL(req.url, 'http://x').pathname]
    if (body === null) return
    res.writeHead(body === undefined ? 404 : 200, { 'content-type': 'text/html' })
    res.end(body ?? 'missing')
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  try { return await run(`http://127.0.0.1:${server.address().port}`) } finally { server.closeAllConnections(); server.close() }
}
const paths = (pages) => pages.filter((p) => p.name !== '404').map((p) => new URL(p.url).pathname)
const audit = (url, args = [], env = {}) => new Promise((ok) => execFile(process.execPath, [join(here, '..', 'audit.mjs'), url, ...args], { env: { ...process.env, ...env }, timeout: 30000 }, (_, out) => ok(out)))

test('link rules', () => {
  assert.deepEqual(htmlHrefs('<a class="x" href="/a">a</a><a href=/b>b</a><a\nhref=\'/c\'>c</a><area href="/no">'), ['/a', '/b', '/c'])
  assert.deepEqual(pageLinks(['#top', '/a?x=1#y', '/a', 'https://else.where/', 'mailto:x@y.z', '/f.pdf', '/b.html'], 'http://s.t/'), ['http://s.t/a', 'http://s.t/b.html'])
  for (const u of ['http://s.t/docs', 'http://s.t/docs/', 'http://s.t/docs/index.html']) assert.equal(folderOf(u), '/docs/')
  assert.equal(folderOf('http://s.t/'), '/')
})

test('a start URL that is one page of a site covers the whole origin', () => {
  assert.equal(scopeFor('http://s.t/about/', ['http://s.t/', 'http://s.t/about/', 'http://s.t/about', 'http://s.t/work/']), '/')
  assert.equal(scopeFor('http://s.t/docs/', ['http://s.t/', 'http://s.t/docs/start/']), '/docs/')
  assert.equal(scopeFor('http://s.t/docs/', ['http://s.t/docs/start/'], true), '/')
})

test('pickPages: one page per type, and a 404', () => site({ '/': a('/about/', '/work/one/', '/work/two/', '/cv.pdf'), '/about/': a('/'), '/work/one/': a('/') }, async (base) => {
  const got = await pickPages(`${base}/`, 8)
  assert.deepEqual(got.map((p) => p.name), ['home', 'about', 'work-item', '404'])
  assert.match(got[3].url, /\/__shoot-missing-page-\d+$/)
}))

test('pickPages and the audit stay under the start path, and --whole-origin widens them', () => site({
  '/': a('/about/'), '/about/': a('/'),
  '/skills/x/': a('/', '/about/', '/skills/x/jury/', '/skills/y/', '/gone/'), '/skills/x/jury/': a('/skills/x/'), '/skills/y/': a('/'),
}, async (base) => {
  const start = `${base}/skills/x/`
  const got = await pickPages(start, 8)
  assert.deepEqual(paths(got), ['/skills/x/', '/skills/x/jury/'])
  assert.match(new URL(got.at(-1).url).pathname, /^\/skills\/x\/__shoot/)
  assert.ok(paths(await pickPages(start, 8, { wholeOrigin: true })).includes('/about/'))
  const out = await audit(start)
  assert.match(out, /2 pages crawled .*only under \/skills\/x\//)
  assert.match(out, /FAIL\s+\/gone\/\s+HTTP 404/, 'a dead link outside the path is still reported')
  assert.match(await audit(start, ['--whole-origin']), /5 pages crawled/)
}))

test('pickPages follows links drawn by script', () => site({ '/': '<!doctype html><div id="root"></div><script src="/app.js"></script>', '/about/': '<div id="root"></div>' }, async (base) => {
  const asked = []
  const render = async (u) => { asked.push(new URL(u).pathname); return [`${base}/`, `${base}/about/`] }
  assert.deepEqual(paths(await pickPages(`${base}/`, 8, { render })), ['/', '/about/'])
  assert.deepEqual(asked, ['/', '/about/'])
  assert.match(await audit(`${base}/`), /WARN\s+\/\s+no links in the HTML/)
}))

test('a link that never answers does not hold the crawl or the audit', { timeout: 30000 }, () => site({ '/': a('/slow/', '/about/'), '/slow/': null, '/about/': a('/') }, async (base) => {
  await assert.rejects(fetchPage(`${base}/slow/`, 300), { name: 'TimeoutError' })
  assert.deepEqual(paths(await pickPages(`${base}/`, 8, { timeout: 300 })), ['/', '/slow/', '/about/'])
  const out = await audit(`${base}/`, [], { SHOWPIECE_FETCH_MS: '500' })
  assert.match(out, /FAIL\s+\/slow\/\s+internal link did not load: no answer in 0\.5 s/)
  assert.match(out, /2 pages crawled/)
}))
