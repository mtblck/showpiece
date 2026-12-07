// Records the test app in fixtures/app with capture.mjs: sign-in, waits, new steps, redaction, variants and the
// failure report. Skipped where Playwright's Chromium or FFmpeg is missing (CI has neither).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { start } from './fixtures/app/server.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const capture = join(here, '..', 'capture.mjs')

function canRecord() {
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }) } catch { return false }
  for (const from of [process.cwd() + '/', import.meta.url]) { try { createRequire(from).resolve('playwright'); return true } catch {} }
  try { createRequire(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/').resolve('playwright'); return true } catch { return false }
}
const skip = canRecord() ? false : 'needs Playwright and FFmpeg'

const gifSize = (f) => { const b = readFileSync(f); return [b.readUInt16LE(6), b.readUInt16LE(8)] }
// The darkest pixel of a GIF's last frame, 0 (black) to 255 (white).
const darkest = (f) => Math.min(...execFileSync('ffmpeg', ['-loglevel', 'error', '-sseof', '-0.1', '-i', f, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray', '-']))
const runCapture = (args, env = {}) => new Promise((r) => execFile(process.execPath, [capture, ...args], { env: { ...process.env, ...env }, timeout: 180000 }, (e, stdout, stderr) => r({ code: e ? e.code : 0, stdout, stderr })))

test('records a signed-in app in variants, redacts, and reports the shot that failed', { skip, timeout: 240000 }, async () => {
  const server = await start({ delay: 800 })
  const dir = mkdtempSync(join(tmpdir(), 'fd-capture-test-'))
  try {
    writeFileSync(join(dir, 'shots.json'), JSON.stringify({
      url: `http://127.0.0.1:${server.address().port}`,
      viewport: { width: 900, height: 600 },
      scale: 1,
      timeout: 4000,
      login: [
        { type: 'input[name=email]', text: 'demo.user@example.com', delay: 5 },
        { type: 'input[name=password]', env: 'FD_TEST_PASSWORD', delay: 5 },
        { click: 'button', until: '#load' },
      ],
      shots: [
        {
          name: 'report', start: '/', redact: ['email', 'token'], variants: ['light', 'phone-dark'], lead: 200, hold: 300,
          steps: [{ hover: '#account' }, { click: '#load', until: 'table' }, { press: 'Mod+K' }, { press: 'Escape' }, { scrollTo: '#pricing' }],
        },
        { name: 'key-redacted', start: '/', redact: ['token'], crop: '#key', pad: 0, lead: 100, hold: 200, steps: [{ hover: '#key' }] },
        { name: 'key-plain', start: '/', crop: '#key', pad: 0, lead: 100, hold: 200, steps: [{ hover: '#key' }] },
        { name: 'broken', start: '/', steps: [{ click: '#load' }, { click: '#missing', timeout: 1000 }] },
      ],
    }))
    const r = await runCapture([join(dir, 'shots.json')], { FD_TEST_PASSWORD: 'correct-horse' })
    assert.equal(r.code, 1, r.stderr)
    assert.deepEqual(gifSize(join(dir, 'report-light.gif')), [900, 600])
    assert.deepEqual(gifSize(join(dir, 'report-phone-dark.gif')), [393, 852])
    // The key is black text on a light card: plain, it has near-black pixels; redacted, only a grey blur.
    assert.ok(darkest(join(dir, 'key-plain.gif')) < 80, 'plain key shows dark glyphs')
    assert.ok(darkest(join(dir, 'key-redacted.gif')) > 100, `redacted key is blurred (darkest ${darkest(join(dir, 'key-redacted.gif'))})`)
    assert.ok(existsSync(join(dir, 'broken.failed.png')))
    const report = readFileSync(join(dir, 'capture-report.md'), 'utf8')
    assert.match(report, /4 of 5 recordings made, 1 failed/)
    assert.match(report, /\| broken \| step 2: click "#missing" \| Waited 1 s and gave up\. \(no element matches "#missing"\) \| \[broken\.failed\.png\]/)
    assert.match(r.stderr, /1 of 5 failed/)

    // A wrong password fails at the login step, records nothing and says where it stopped.
    const bad = await runCapture([join(dir, 'shots.json'), '--only', 'key-plain'], { FD_TEST_PASSWORD: 'wrong' })
    assert.equal(bad.code, 1)
    assert.match(bad.stderr, /login: login step 4: click "button": Waited 4 s after the step for "#load" to appear \(no element matches "#load"\)/)
    assert.ok(existsSync(join(dir, 'login.failed.png')))
  } finally {
    server.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('--check validates a shot list without a browser', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fd-capture-check-'))
  try {
    writeFileSync(join(dir, 'ok.json'), JSON.stringify({ url: 'http://x', variants: ['light', 'dark'], shots: [{ name: 'a', steps: [{ click: 'b' }] }, { name: 'b' }] }))
    assert.match(execFileSync(process.execPath, [capture, join(dir, 'ok.json'), '--check'], { encoding: 'utf8' }), /2 shots, 4 recordings, no problems/)
    writeFileSync(join(dir, 'bad.json'), JSON.stringify({ url: 'http://x', shots: [{ name: 'a', steps: [{ clik: 'b' }] }] }))
    let err
    try { execFileSync(process.execPath, [capture, join(dir, 'bad.json'), '--check'], { encoding: 'utf8', stdio: 'pipe' }) } catch (e) { err = e }
    assert.equal(err.status, 2)
    assert.match(err.stderr, /shot "a"\.steps\[0\]: unknown key "clik"/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
