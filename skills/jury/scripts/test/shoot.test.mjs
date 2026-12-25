// Runs shoot.mjs on the mobile fixture when Playwright and a Chromium can be found; CI without
// Playwright skips it and says why.
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'node:http'
import { serve } from '../serve.mjs'

const here = dirname(fileURLToPath(import.meta.url))
let playwright = null
try { playwright = createRequire(join(process.cwd(), 'noop.js')).resolve('playwright') } catch {}

// Each test mostly waits on its own browser, so three run side by side.
describe('shoot.mjs', { concurrency: 3 }, () => {

test('shoots desktop, a throttled phone, a 360 px phone and landscape', { skip: playwright ? false : 'Playwright is not installed here', timeout: 240000 }, async () => {
  const server = await serve(join(here, 'fixtures', 'mobile'), 0)
  const out = mkdtempSync(join(tmpdir(), 'jury-shoot-'))
  try {
    await new Promise((ok, fail) => execFile(process.execPath, [join(here, '..', 'shoot.mjs'), `http://127.0.0.1:${server.address().port}/`, '--out', out, '--hovers', '0', '--steps', '1', '--no-throttle'], { timeout: 220000 }, (e, so, se) => (e ? fail(new Error(se || e.message)) : ok(so))))
    const r = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'))
    for (const f of ['d-01-hero', 'm-01-hero', 's-01-hero', 'l-01-hero', 'r-01-hero']) assert.ok(existsSync(join(out, `${f}.png`)), f)
    assert.deepEqual(r.small.viewport, { width: 360, height: 800 })
    assert.equal(r.small.overflowX, false)
    assert.equal(r.landscape.h1Visible, true)
    assert.equal(r.mobile.vitals.taps, 1, 'the menu button was tapped')
    assert.equal(typeof r.mobile.vitals.inpMs === 'number' || r.mobile.vitals.inpMs === null, true)
    for (const f of ['d-80-motion-intro', 'd-81-motion-scroll']) assert.ok(existsSync(join(out, `${f}.png`)), f)
    assert.ok(r.motion.intro.frames > 5 && r.motion.intro.times.length <= 12, 'the intro strip has timed frames')
    assert.ok(r.motion.scroll.changed.some((c) => c > 0), 'the scroll strip saw the page move')
  } finally {
    server.close()
  }
})

test('a page that fails leaves the pages beside it alone, and gets one more try', { skip: playwright ? false : 'Playwright is not installed here', timeout: 300000 }, async () => {
  // /bad drops every connection once the pages beside it are being shot; /flaky drops only the first.
  let flaky = 0
  const server = createServer((req, res) => {
    const nav = req.headers['sec-fetch-dest'] === 'document'
    if (nav && (req.url === '/bad/' || (req.url === '/flaky/' && !flaky++))) { setTimeout(() => req.socket.destroy(), 2500); return }
    res.setHeader('content-type', 'text/html')
    res.end(`<!doctype html><html lang="en"><title>${req.url}</title><h1>Page ${req.url}</h1><a href="/bad/">Bad</a> <a href="/flaky/">Flaky</a><p style="height:1800px">Text</p>`)
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(undefined)))
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address())
  const out = mkdtempSync(join(tmpdir(), 'jury-fail-'))
  try {
    await new Promise((ok, fail) => execFile(process.execPath, [join(here, '..', 'shoot.mjs'), `http://127.0.0.1:${port}/`, '--crawl', '--phase', 'desktop', '--out', out, '--hovers', '0', '--steps', '1'], { timeout: 280000 }, (e, so, se) => (e ? fail(new Error(se || e.message)) : ok(so))))
    const summary = JSON.parse(readFileSync(join(out, 'summary.json'), 'utf8'))
    const failed = summary.filter((s) => s.shootFailed)
    assert.deepEqual(failed.map((s) => s.page), ['bad'], JSON.stringify(failed))
    assert.match(failed[0].shootFailed, /page\.goto/)
    assert.ok(existsSync(join(out, 'flaky', 'report.json')), 'the second try got it')
  } finally {
    server.close()
  }
})

test('--quick crawls home and the 404, with keyboard and hover on home only', { skip: playwright ? false : 'Playwright is not installed here', timeout: 300000 }, async () => {
  const server = await serve(join(here, 'fixtures', 'mobile'), 0)
  const out = mkdtempSync(join(tmpdir(), 'jury-quick-'))
  try {
    await new Promise((ok, fail) => execFile(process.execPath, [join(here, '..', 'shoot.mjs'), `http://127.0.0.1:${server.address().port}/`, '--quick', '--out', out, '--hovers', '0', '--steps', '1', '--no-throttle'], { timeout: 280000 }, (e, so, se) => (e ? fail(new Error(se || e.message)) : ok(so))))
    const summary = JSON.parse(readFileSync(join(out, 'summary.json'), 'utf8'))
    assert.deepEqual(summary.map((s) => s.page), ['home', '404'])
    const home = JSON.parse(readFileSync(join(out, 'home', 'report.json'), 'utf8'))
    const missing = JSON.parse(readFileSync(join(out, '404', 'report.json'), 'utf8'))
    assert.ok(home.keyboard && home.hover, 'home has the keyboard and hover passes')
    assert.equal(missing.keyboard, undefined)
    assert.ok(missing.notes.some((n) => n.includes('home page of a crawl only')))
    for (const r of [home, missing]) assert.ok(r.mobile.vitals, 'the phone pass ran after the rest')
  } finally {
    server.close()
  }
})

test('--pages re-shoots one page, keeps the rest, and diff.mjs shows what changed', { skip: playwright ? false : 'Playwright is not installed here', timeout: 400000 }, async () => {
  const { cpSync, appendFileSync } = await import('node:fs')
  const site = mkdtempSync(join(tmpdir(), 'jury-site-'))
  cpSync(join(here, 'fixtures', 'mobile'), site, { recursive: true })
  const server = await serve(site, 0)
  const out = mkdtempSync(join(tmpdir(), 'jury-pages-'))
  const run = (script, args, timeout = 280000) => new Promise((ok, fail) => execFile(process.execPath, [join(here, '..', script), ...args], { timeout }, (e, so, se) => (e ? fail(new Error(se || e.message)) : ok(so))))
  const base = `http://127.0.0.1:${server.address().port}/`
  try {
    await run('shoot.mjs', [base, '--quick', '--out', out, '--hovers', '0', '--steps', '1', '--no-throttle', '--no-motion'])
    appendFileSync(join(site, 'style.css'), '\nbody { background: #c00 !important; }\n')
    await run('shoot.mjs', [base, '--pages', 'home', '--out', out, '--hovers', '0', '--steps', '1', '--no-throttle', '--no-motion'])
    const summary = JSON.parse(readFileSync(join(out, 'summary.json'), 'utf8'))
    assert.deepEqual(summary.map((s) => s.page), ['home', '404'], 'the 404 entry is kept')
    assert.ok(existsSync(join(out, '.before', 'home', 'report.json')), 'the old home evidence was kept')
    assert.ok(!existsSync(join(out, '.before', '404')), 'only the re-shot page moved')
    await run('diff.mjs', [out], 120000)
    const md = readFileSync(join(out, '.diff', 'diff.md'), 'utf8')
    assert.match(md, /## home/)
    assert.match(md, /d-01-hero\.png: [\d.]+% changed/)
    assert.ok(existsSync(join(out, '.diff', 'home', 'd-01-hero.png')))
  } finally {
    server.close()
  }
})

test('--nav: the transition strip starts on the page being left', { skip: playwright ? false : 'Playwright is not installed here', timeout: 240000 }, async () => {
  const server = await serve(join(here, 'fixtures', 'nav'), 0)
  const out = mkdtempSync(join(tmpdir(), 'jury-nav-'))
  try {
    await new Promise((ok, fail) => execFile(process.execPath, [join(here, '..', 'shoot.mjs'), `http://127.0.0.1:${server.address().port}/`, '--nav', '--out', out, '--hovers', '0', '--steps', '1', '--no-throttle', '--no-motion'], { timeout: 220000 }, (e, so, se) => (e ? fail(new Error(se || e.message)) : ok(so))))
    const r = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'))
    assert.equal(r.desktop.nav?.href, '/about/')
    const t = r.motion.transition
    assert.ok(t, 'a transition strip was made')
    assert.ok(t.times[0] <= 150, `the first frame is from the click, at ${t.times[0]} ms`)
    // White home page to dark about page: if the strip began after the navigation, nothing would change.
    assert.ok(t.changed.some((c) => c > 0.3), `the strip shows the page change: ${JSON.stringify(t)}`)
  } finally {
    server.close()
  }
})

test('--phase desktop then --phase phone leaves the same evidence as one crawl', { skip: playwright ? false : 'Playwright is not installed here', timeout: 300000 }, async () => {
  const server = await serve(join(here, 'fixtures', 'mobile'), 0)
  const out = mkdtempSync(join(tmpdir(), 'jury-phase-'))
  const shoot = (phase) => new Promise((ok, fail) => execFile(process.execPath, [join(here, '..', 'shoot.mjs'), `http://127.0.0.1:${server.address().port}/`, '--quick', '--out', out, '--hovers', '0', '--steps', '1', '--no-throttle', '--no-motion', '--phase', phase], { timeout: 140000 }, (e, so, se) => (e ? fail(new Error(se || e.message)) : ok(so))))
  try {
    await shoot('desktop')
    assert.ok(existsSync(join(out, 'home', 'd-01-hero.png')))
    assert.equal(existsSync(join(out, 'home', 'm-01-hero.png')), false, 'no phone frames after the desktop phase')
    assert.equal(JSON.parse(readFileSync(join(out, 'summary.json'), 'utf8')).length, 2)
    await shoot('phone')
    assert.ok(existsSync(join(out, 'home', 'd-01-hero.png')), 'the desktop frames are kept')
    assert.ok(existsSync(join(out, 'home', 'm-01-hero.png')))
    const r = JSON.parse(readFileSync(join(out, 'home', 'report.json'), 'utf8'))
    assert.equal(typeof r.desktop.title, 'string')
    assert.ok(r.mobile.vitals && r.small && r.keyboard, 'one report holds both phases')
    const summary = JSON.parse(readFileSync(join(out, 'summary.json'), 'utf8'))
    assert.deepEqual(summary.map((p) => p.page), ['home', '404'])
    assert.ok(summary.every((p) => !p.shootFailed && !p.phoneFailed))
  } finally {
    server.close()
  }
})

test('times a loader as it ran, shoots a one-screen page once, and follows a menu drawn by script', { skip: playwright ? false : 'Playwright is not installed here', timeout: 240000 }, async () => {
  const { mkdirSync, writeFileSync, readdirSync } = await import('node:fs')
  const site = mkdtempSync(join(tmpdir(), 'jury-spa-'))
  writeFileSync(join(site, 'index.html'), '<!doctype html><title>Home</title><main style="height:2400px"><h1>Home</h1><nav></nav></main><div id="loader" style="position:fixed;inset:0;background:#111"></div><script src="/app.js"></script>')
  writeFileSync(join(site, 'app.js'), "document.querySelector('nav').innerHTML = '<a href=\"/about/\">About</a>'; setTimeout(() => document.getElementById('loader').remove(), 1000)")
  mkdirSync(join(site, 'about'))
  writeFileSync(join(site, 'about', 'index.html'), `<!doctype html><title>About</title><h1>About</h1><p>${'One screen of words, long enough not to look like a start screen. '.repeat(12)}</p>`)
  const server = await serve(site, 0)
  const out = mkdtempSync(join(tmpdir(), 'jury-spa-out-'))
  try {
    await new Promise((ok, fail) => execFile(process.execPath, [join(here, '..', 'shoot.mjs'), `http://127.0.0.1:${server.address().port}/`, '--crawl', '--out', out, '--hovers', '0', '--no-throttle', '--no-motion'], { timeout: 230000 }, (e, so, se) => (e ? fail(new Error(se || e.message)) : ok())))
    const summary = JSON.parse(readFileSync(join(out, 'summary.json'), 'utf8'))
    assert.deepEqual(summary.map((s) => s.page), ['home', 'about', '404'])
    const home = JSON.parse(readFileSync(join(out, 'home', 'report.json'), 'utf8'))
    for (const ms of [home.desktop.loaderMs, home.mobile.loaderMs]) assert.ok(ms >= 1000 && ms < 1900, `the loader ran 1000 ms, recorded as ${ms}`)
    assert.ok(existsSync(join(out, 'home', 'd-03-scroll.png')))
    assert.deepEqual([home.desktop.seen, home.mobile.seen.share], [{ frames: 3, share: 1 }, 1], '2400 px takes three screens')
    for (const p of ['about', '404']) assert.ok(!readdirSync(join(out, p)).some((f) => /-scroll/.test(f)), `${p} cannot scroll, so it has no scroll frames`)
  } finally {
    server.close()
  }
})
})
