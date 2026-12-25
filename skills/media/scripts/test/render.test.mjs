// render.mjs --preset and conform.mjs make files that check-store.mjs passes. Skipped where Playwright's
// Chromium or FFmpeg is missing (CI has neither).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { checkStore } from '../check-store.mjs'

const scripts = join(dirname(fileURLToPath(import.meta.url)), '..')
const has = (cmd) => { try { execFileSync(cmd, ['-version'], { stdio: 'ignore' }); return true } catch { return false } }
function hasPlaywright() {
  for (const from of [process.cwd() + '/', import.meta.url]) { try { createRequire(from).resolve('playwright'); return true } catch {} }
  try { createRequire(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/').resolve('playwright'); return true } catch { return false }
}
const node = (script, args) => spawnSync(process.execPath, [join(scripts, script), ...args], { encoding: 'utf8', timeout: 120000 })

const scene = (w, h) => `<!doctype html><meta name="scene" content="${w}x${h}">
<style>html,body{margin:0;width:${w}px;height:${h}px;background:transparent}div{width:50%;height:50%;background:#2a6;animation:a 1s forwards}@keyframes a{to{opacity:.5}}</style><div></div>`

test('render.mjs --preset writes exact store sizes with no alpha, and refuses previews', { skip: has('ffmpeg') && hasPlaywright() ? false : 'needs Playwright and FFmpeg', timeout: 180000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'showpiece-render-test-'))
  try {
    writeFileSync(join(dir, 'tall.html'), scene(360, 640))
    writeFileSync(join(dir, 'wide.html'), scene(512, 250))
    writeFileSync(join(dir, 'wrong.html'), scene(400, 400))
    mkdirSync(join(dir, 'store/play/phone'), { recursive: true })
    for (const n of [1, 2]) assert.equal(node('render.mjs', [join(dir, 'tall.html'), '--preset', 'play-phone', '--out', join(dir, `store/play/phone/${n}.png`)]).status, 0)
    assert.equal(node('render.mjs', [join(dir, 'wide.html'), '--preset', 'play-feature', '--out', join(dir, 'store/play/feature-graphic.png')]).status, 0)
    const wrong = node('render.mjs', [join(dir, 'wrong.html'), '--preset', 'play-feature'])
    assert.equal(wrong.status, 2)
    assert.match(wrong.stderr, /content="512x250"/)
    const preview = node('render.mjs', [join(dir, 'tall.html'), '--preset', 'app-store-preview'])
    assert.equal(preview.status, 2)
    assert.match(preview.stderr, /2\.3\.4/)
    const r = checkStore(join(dir, 'store'))
    assert.deepEqual(r.findings.filter((f) => f.level === 'error'), [])
    assert.deepEqual(r.files.map((f) => [f.width, f.height, f.alpha]), [[1080, 1920, false], [1080, 1920, false], [1024, 500, false]])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('conform.mjs makes an app preview from a recording, and refuses one too short', { skip: has('ffmpeg') ? false : 'needs FFmpeg', timeout: 180000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'showpiece-conform-test-'))
  try {
    const rec = (name, s) => execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=402x874:rate=60', '-t', String(s), '-pix_fmt', 'yuv420p', join(dir, name)])
    rec('long.mov', 34)
    rec('short.mov', 6)
    mkdirSync(join(dir, 'store/app-store/previews'), { recursive: true })
    const ok = node('conform.mjs', [join(dir, 'long.mov'), '--start', '2', '--out', join(dir, 'store/app-store/previews/tour.mp4')])
    assert.equal(ok.status, 0, ok.stderr)
    assert.match(ok.stdout, /886x1920 {2}30\.0 s at 30 fps, silent audio track added/)
    const short = node('conform.mjs', [join(dir, 'short.mov')])
    assert.equal(short.status, 1)
    assert.match(short.stderr, /15 to 30 seconds/)
    const r = checkStore(join(dir, 'store'))
    assert.deepEqual(r.findings.filter((f) => f.file.includes('previews')), [])
    const v = r.files[0]
    assert.deepEqual([v.width, v.height, v.audio, Math.round(v.fps)], [886, 1920, true, 30])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('render.mjs --out clip.mp4 writes clip.mp4 and clip.gif, each in its own format', { skip: has('ffmpeg') && hasPlaywright() ? false : 'needs Playwright and FFmpeg', timeout: 180000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'showpiece-mp4-test-'))
  try {
    writeFileSync(join(dir, 'a.html'), scene(160, 90))
    const r = node('render.mjs', [join(dir, 'a.html'), '--out', join(dir, 'clip.mp4'), '--mp4', '--fps', '10'])
    assert.equal(r.status, 0, r.stderr)
    assert.equal(readFileSync(join(dir, 'clip.gif')).subarray(0, 3).toString(), 'GIF')
    assert.equal(readFileSync(join(dir, 'clip.mp4')).subarray(4, 8).toString(), 'ftyp')
    assert.ok(!existsSync(join(dir, 'clip.mp4.mp4')))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
