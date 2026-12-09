// Runs the loading-screen detector in a real page when Playwright can be found; CI skips it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loaderScan } from '../loader.mjs'
import { serve } from '../serve.mjs'

const here = dirname(fileURLToPath(import.meta.url))
let playwright = null
try { playwright = createRequire(join(process.cwd(), 'noop.js')).resolve('playwright') } catch {}
const skip = playwright ? false : 'Playwright is not installed here'

const overlay = (attrs, text = '', style = 'background:#111') =>
  `<body style="margin:0"><main style="height:200vh"><h1>Page</h1></main><div ${attrs} style="position:fixed;inset:0;${style}">${text}</div></body>`

test('finds loaders by id, name or readout, and leaves look-alikes alone', { skip, timeout: 60000 }, async () => {
  const { launch } = await import('../browser.mjs')
  const browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const scan = (mark = false) => page.evaluate(`(${loaderScan})(${mark})`)
  const cases = [
    [overlay('id="loader"'), '#loader'],
    [overlay('class="site-preloader"'), 'overlay named as a loader'],
    [overlay('class="splash"'), 'overlay named as a loader'],
    [overlay('class="intro"', '<span>47%</span>'), 'overlay with progress'],
    [overlay('class="intro"', '<span>083</span>'), 'overlay with progress'],
    [overlay('class="intro"', '<progress max="100" value="40"></progress>'), 'overlay with progress'],
    [overlay('class="intro"', '404'), null],
    [overlay('class="bg"'), null],
    [overlay('class="loading"', '', 'background:transparent'), null],
    [overlay('class="loader"', '', 'background:#111;inset:auto;width:200px;height:200px'), null],
    [overlay('class="intro"', 'Welcome to our studio, scroll to begin 2026'), null],
  ]
  try {
    for (const [html, want] of cases) {
      await page.setContent(html)
      const got = await scan()
      assert.equal(got?.how ?? null, want, html)
    }
    // A marked loader is followed after its readout is gone, until it fades or moves away.
    await page.setContent(overlay('class="intro"', '<span>90%</span>'))
    assert.equal((await scan(true)).how, 'overlay with progress')
    await page.evaluate(() => { document.querySelector('.intro').textContent = '' })
    assert.ok(await scan(), 'still showing without its readout')
    await page.evaluate(() => { document.querySelector('.intro').style.transform = 'translateY(-100%)' })
    assert.equal(await scan(), null, 'moved off screen counts as gone')
    // Some sites keep the loader element and turn it into the first screen: over once it stops taking
    // clicks or says it has loaded.
    await page.setContent(overlay('class="splash"'))
    assert.ok(await scan(true))
    await page.evaluate(() => { document.querySelector('.splash').style.pointerEvents = 'none' })
    assert.equal(await scan(), null, 'no longer takes clicks')
    await page.setContent(overlay('class="splash"'))
    assert.ok(await scan(true))
    await page.evaluate(() => { document.querySelector('.splash').classList.add('is-loaded') })
    assert.equal(await scan(), null, 'says it has loaded')
    await page.setContent(overlay('class="veil"', 'Loading the website, please wait'))
    assert.equal((await scan()).how, 'overlay that says loading')
  } finally {
    await browser.close()
  }
})

test('shoot.mjs waits for a script-added counting overlay', { skip, timeout: 240000 }, async () => {
  const server = await serve(join(here, 'fixtures', 'loader'), 0)
  const out = mkdtempSync(join(tmpdir(), 'jury-loader-'))
  try {
    await new Promise((ok, fail) => execFile(process.execPath, [join(here, '..', 'shoot.mjs'), `http://127.0.0.1:${server.address().port}/`, '--out', out, '--hovers', '0', '--steps', '1', '--no-throttle', '--no-motion'], { timeout: 220000 }, (e, so, se) => (e ? fail(new Error(se || e.message)) : ok(so))))
    const r = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'))
    assert.equal(r.desktop.loader?.how, 'overlay with progress')
    assert.equal(r.desktop.loader?.el, 'div.intro-screen')
    assert.ok(r.desktop.loaderMs >= 1500, `loaderMs ${r.desktop.loaderMs}`)
    assert.ok(r.mobile.loader, 'the phone pass found it too')
    assert.ok(!r.errors.some((e) => e.includes('loader still present')))
  } finally {
    server.close()
  }
})
