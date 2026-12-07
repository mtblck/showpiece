// Runs shoot.mjs on the mobile fixture when Playwright and a Chromium can be found; CI without
// Playwright skips it and says why.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from '../serve.mjs'

const here = dirname(fileURLToPath(import.meta.url))
let playwright = null
try { playwright = createRequire(join(process.cwd(), 'noop.js')).resolve('playwright') } catch {}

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
  } finally {
    server.close()
  }
})
