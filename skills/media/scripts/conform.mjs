#!/usr/bin/env node
// Turns a screen recording of the app (Simulator, emulator or device) into an App Store app preview: the
// accepted size for its orientation, at most 30 fps, H.264 with a stereo AAC track, 15 to 30 seconds.
// Apple allows only screen captures of the app itself in previews (App Review Guidelines 2.3.4), which is
// why this starts from a recording and not from a drawn scene.
// Usage: node conform.mjs <recording.mov|mp4> [--out file.mp4] [--start S] [--seconds N] [--pad '#000000']
// Needs FFmpeg. Writes only the file it's asked for.

import { existsSync, statSync } from 'node:fs'
import { resolve, dirname, basename, extname, join, relative } from 'node:path'
import { needFfmpeg, probe, encodePreview, parseArgs } from './lib.mjs'
import { PRESETS } from './presets.mjs'

const usage = "Usage: node conform.mjs <recording> [--out file.mp4] [--start S] [--seconds N] [--pad '#000000']"
const args = parseArgs(process.argv.slice(2), ['--out', '--start', '--seconds', '--pad'])
const input = args._[0]
if (!input || !existsSync(input)) { console.error(usage); process.exit(2) }
const preset = PRESETS['app-store-preview']
const [minS, maxS] = preset.seconds
const pad = args.pad ?? '#000000'
if (!/^#[0-9a-fA-F]{6}$/.test(pad)) { console.error(`--pad takes a color like #0b0b0f, not "${pad}"`); process.exit(2) }
const start = Number(args.start ?? 0)
if (!(start >= 0)) { console.error('--start takes seconds, 0 or more'); process.exit(2) }
needFfmpeg()

const file = resolve(input)
const src = probe(file)
if (!src.width || !src.height) { console.error(`${input} has no video stream`); process.exit(1) }
const left = src.seconds - start
const seconds = Math.min(Number(args.seconds ?? maxS), maxS, left)
if (!(seconds >= minS)) {
  console.error(`An app preview runs ${minS} to ${maxS} seconds; ${input} has ${left.toFixed(1)} s from ${start} s. Record longer.`)
  process.exit(1)
}
const landscape = src.width > src.height
const [width, height] = landscape ? [preset.height, preset.width] : [preset.width, preset.height]
const shape = (src.width / src.height) / (width / height)
if (Math.abs(shape - 1) > 0.05) console.error(`warn  ${src.width}x${src.height} isn't the preview's shape; it will be padded with ${pad} to ${width}x${height}`)

const out = resolve(args.out ?? join(dirname(file), basename(file, extname(file)) + '-preview.mp4'))
if (out === file) { console.error('--out must differ from the recording'); process.exit(2) }
encodePreview(file, out, { width, height, fps: preset.fps, start, seconds, pad, audio: src.audio })
const size = statSync(out).size
console.log(`${relative(process.cwd(), out) || out}  ${(size / 1024 / 1024).toFixed(1)} MB  ${width}x${height}  ${seconds.toFixed(1)} s at ${preset.fps} fps${src.audio ? '' : ', silent audio track added'}`)
if (size > preset.maxBytes) { console.error('Over 500 MB, App Store Connect will refuse it; shorten it.'); process.exit(1) }
