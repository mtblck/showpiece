// strip-video.mjs: frame picking without FFmpeg, and a real strip where FFmpeg is installed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseScores, pick, strip } from '../strip-video.mjs'

let ffmpeg = false
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); ffmpeg = true } catch {}

test('parses FFmpeg scene scores', () => {
  const text = 'frame:0    pts:0       pts_time:0\nlavfi.scene_score=0.000000\nframe:1    pts:512     pts_time:0.0333\nlavfi.scene_score=0.420000\n'
  assert.deepEqual(parseScores(text), [{ n: 0, t: 0, score: 0 }, { n: 1, t: 0.0333, score: 0.42 }])
})

test('picks the frames after each change, then fills the longest gaps', () => {
  const frames = Array.from({ length: 120 }, (_, i) => ({ n: i, t: i / 30, score: i === 30 || i === 75 ? 1 : 0 }))
  const p = pick(frames, 12)
  assert.equal(p.length, 12)
  assert.equal(p[0], 0)
  assert.equal(p.at(-1), 119)
  assert.ok(p.includes(30) && p.includes(75), 'both cuts are in the strip')
  const still = pick(frames.map((f) => ({ ...f, score: 0 })), 5)
  assert.equal(still.length, 5)
  assert.deepEqual(pick(frames.slice(0, 4), 12), [0, 1, 2, 3])
})

test('draws a labeled strip from a recording', { skip: ffmpeg ? false : 'FFmpeg is not installed here', timeout: 60000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'strip-'))
  const rec = join(dir, 'rec.mp4')
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=white:s=200x400:d=1[a];color=c=navy:s=200x400:d=1[b];[a][b]concat=n=2:v=1', '-r', '30', '-pix_fmt', 'yuv420p', rec])
  const r = strip(rec, { frames: 8, width: 160 })
  assert.ok(existsSync(r.png))
  assert.equal(r.times.length, 8)
  assert.ok(r.times.some((t) => t >= 0.99 && t <= 1.05), `the cut at 1 s is picked: ${r.times}`)
  assert.ok(r.changes.some((c) => c > 0.3))
  assert.equal(readFileSync(r.png).subarray(1, 4).toString(), 'PNG')
})
