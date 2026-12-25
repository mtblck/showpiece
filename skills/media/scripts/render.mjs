#!/usr/bin/env node
// Renders an explainer scene (an HTML file animated with CSS or the Web Animations API) to a GIF, frame by frame.
// Every animation is paused and stepped to each frame's time before the screenshot, so each frame lands on its
// exact time however slow the machine is, unlike a screen recording.
// Usage: node render.mjs <scene.html> [--out file.gif] [--seconds N] [--fps 25] [--scale 2] [--mp4] [--poster S]
//        node render.mjs <scene.html> --preset <name> [--out file.png] [--at S]   (one PNG at a size from presets.mjs: og, store screenshots, Play graphics)
//        node render.mjs <scene.html> --still [--out file.png] [--at S]   (one PNG: a hero, or a poster frame)
// Needs Playwright's Chromium and FFmpeg. Writes only the files it's asked for (and a temp folder it removes).

import { mkdtempSync, rmSync, existsSync, statSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, dirname, basename, extname, relative } from 'node:path'
import { pathToFileURL } from 'node:url'
import { needFfmpeg, loadPlaywright, encodeGif, encodeMp4, flattenPng, parseArgs } from './lib.mjs'
import { PRESETS } from './presets.mjs'

const args = parseArgs(process.argv.slice(2), ['--out', '--seconds', '--fps', '--scale', '--poster', '--at', '--preset'])
const scene = args._[0]
if (!scene || !existsSync(scene)) {
  console.error('Usage: node render.mjs <scene.html> [--out file.gif] [--seconds N] [--fps 25] [--scale 2] [--mp4] [--poster S]\n       node render.mjs <scene.html> --still [--out file.png] [--at S]\n       node render.mjs <scene.html> --preset <name> [--out file.png] [--at S]')
  process.exit(2)
}
const file = resolve(scene)
const preset = args.preset ? PRESETS[args.preset] : null
if (args.preset && !preset) {
  console.error(`Unknown preset "${args.preset}". Use one of: ${Object.keys(PRESETS).join(', ')}`)
  process.exit(2)
}
if (preset?.kind === 'video') {
  console.error('App Store previews may only use screen captures of the app (App Review Guidelines 2.3.4). Record the app, then run conform.mjs on the recording.')
  process.exit(2)
}
if (preset) args.still = true
const defaultExt = args.still ? '.png' : '.gif'
const asked = resolve(args.out ?? join(dirname(file), basename(file, extname(file)) + (preset ? `-${args.preset}` : '') + defaultExt))
// --out may name the GIF or the video: clip.mp4 asks for the video too, and the GIF is clip.gif.
if (!args.still && /\.mp4$/i.test(asked)) args.mp4 = true
const out = args.still ? asked : asked.replace(/\.mp4$/i, '.gif')
const fps = Number(args.fps ?? 25)
let scale = Number(args.scale ?? 2)
if (!args.still || (preset && !preset.alpha)) needFfmpeg()
const { chromium } = await loadPlaywright()

// The scene sets its own size with <meta name="scene" content="800x450"> (CSS pixels; --scale multiplies).
const html = readFileSync(file, 'utf8')
const size = html.match(/<meta\s+name=["']scene["']\s+content=["'](\d+)x(\d+)/i)
const width = size ? Number(size[1]) : 800
const height = size ? Number(size[2]) : 450
if (preset) {
  // The scene's CSS size must have the preset's shape, so one scale gives the exact pixel size.
  scale = preset.width / width
  if (Math.round(height * scale) !== preset.height) {
    console.error(`${args.preset} is ${preset.width}x${preset.height}: set <meta name="scene" content="${preset.scene[0]}x${preset.scene[1]}"> (or any size with that shape)`)
    process.exit(2)
  }
}

const browser = await chromium.launch()
const work = mkdtempSync(join(tmpdir(), 'showpiece-render-'))
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale })
  await page.goto(pathToFileURL(file).href)
  // Faces load only when text first uses them; load every one up front so frame 0 has the right fonts.
  await page.evaluate(() => Promise.all([...document.fonts].map((f) => f.load().catch(() => {}))))
  await page.evaluate(() => document.fonts.ready)
  const info = await page.evaluate(() => {
    const anims = document.getAnimations()
    anims.forEach((a) => a.pause())
    const ends = anims.map((a) => a.effect?.getComputedTiming().endTime ?? 0).filter(Number.isFinite)
    const fonts = [...document.fonts].map((f) => `${f.family} ${f.weight} ${f.status}`)
    return { count: anims.length, end: Math.max(0, ...ends), fonts }
  })
  const failed = info.fonts.filter((f) => f.endsWith('error'))
  if (failed.length) console.error(`warn  font failed to load: ${failed.join(', ')}`)
  if (args.still) {
    // At --at seconds, or with every animation finished.
    const t = args.at !== undefined ? Number(args.at) * 1000 : info.end
    await page.evaluate((t) => document.getAnimations().forEach((a) => { a.currentTime = t }), t)
    await page.screenshot({ path: out })
    // App Store and Play screenshots must have no alpha channel.
    if (preset && !preset.alpha) flattenPng(out)
    console.log(`${relative(process.cwd(), out) || out}  ${(statSync(out).size / 1024).toFixed(0)} KB  ${Math.round(width * scale)}x${Math.round(height * scale)}`)
    await browser.close()
    rmSync(work, { recursive: true, force: true })
    process.exit(0)
  }
  if (info.count === 0) {
    console.error('No CSS or Web Animations in the scene. Scripted animation (requestAnimationFrame, setTimeout) can\'t be stepped; use @keyframes.')
    process.exit(1)
  }
  const seconds = Number(args.seconds ?? (info.end / 1000).toFixed(2))
  if (!(seconds > 0)) {
    console.error('Every animation has an infinite or zero length; pass --seconds')
    process.exit(1)
  }
  const n = Math.round(seconds * fps)
  for (let i = 0; i < n; i++) {
    const t = (i * 1000) / fps
    await page.evaluate((t) => document.getAnimations().forEach((a) => { a.currentTime = t }), t)
    await page.screenshot({ path: join(work, `f${String(i).padStart(5, '0')}.png`) })
  }
  const made = []
  encodeGif(join(work, 'f%05d.png'), fps, out)
  made.push(out)
  if (args.mp4) {
    const mp4 = out.replace(/\.gif$/i, '') + '.mp4'
    encodeMp4(join(work, 'f%05d.png'), fps, mp4)
    made.push(mp4)
  }
  const posterAt = args.poster
  if (posterAt !== undefined) {
    const poster = out.replace(/\.gif$/i, '') + '.png'
    await page.evaluate((t) => document.getAnimations().forEach((a) => { a.currentTime = t }), Number(posterAt) * 1000)
    await page.screenshot({ path: poster })
    made.push(poster)
  }
  for (const m of made) console.log(`${relative(process.cwd(), m) || m}  ${(statSync(m).size / 1024).toFixed(0)} KB`)
  console.log(`${n} frames, ${seconds} s at ${fps} fps, ${Math.round(width * scale)}x${Math.round(height * scale)}`)
} finally {
  await browser.close()
  rmSync(work, { recursive: true, force: true })
}
