#!/usr/bin/env node
// Checks App Store and Google Play graphics against the stores' specifications before anyone uploads them:
// how many there are, their pixel sizes, alpha, file sizes, and for app previews the length, frame rate and
// audio track. Reads only the files under the store folder; never edits anything. Zero dependencies.
// Usage: node check-store.mjs [store dir] [--json]     (default: ./store)
//
// Layout (each platform is checked only if its folder exists; scenes and shot lists may sit beside the files):
//   store/app-store/iphone-6.9/  iphone-6.3/  ipad-13/  previews/
//   store/play/phone/  feature-graphic.png  icon.png

import { readdirSync, statSync, existsSync, openSync, readSync, closeSync } from 'node:fs'
import { join, extname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PRESETS, fits } from './presets.mjs'

const STILL = ['.png', '.jpg', '.jpeg']
const VIDEO = ['.mov', '.m4v', '.mp4']

// ---- reading files: only the bytes needed, never the whole video ----

function readAt(fd, pos, len) {
  const buf = Buffer.alloc(len)
  const n = readSync(fd, buf, 0, len, pos)
  return buf.subarray(0, n)
}

// PNG: size from IHDR; alpha from the color type (4 or 6) or a tRNS chunk before the image data.
export function pngInfo(fd, size) {
  const head = readAt(fd, 0, 33)
  if (head.length < 33 || head.toString('latin1', 1, 4) !== 'PNG' || head.toString('latin1', 12, 16) !== 'IHDR') return null
  const info = { type: 'png', width: head.readUInt32BE(16), height: head.readUInt32BE(20), alpha: [4, 6].includes(head[25]) }
  for (let pos = 33; pos + 8 <= size;) {
    const c = readAt(fd, pos, 8)
    if (c.length < 8) break
    const kind = c.toString('latin1', 4, 8)
    if (kind === 'tRNS') info.alpha = true
    if (kind === 'IDAT' || kind === 'IEND') break
    pos += 12 + c.readUInt32BE(0)
  }
  return info
}

// JPEG: size from the first start-of-frame marker. JPEG has no alpha channel.
export function jpegInfo(fd, size) {
  if (readAt(fd, 0, 2).readUInt16BE(0) !== 0xffd8) return null
  for (let pos = 2; pos + 9 <= size;) {
    const m = readAt(fd, pos, 9)
    if (m[0] !== 0xff) return null
    const marker = m[1]
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { pos += 2; continue }
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { type: 'jpeg', height: m.readUInt16BE(5), width: m.readUInt16BE(7), alpha: false }
    }
    pos += 2 + m.readUInt16BE(2)
  }
  return null
}

// MP4 and QuickTime: walk the boxes. Length from mvhd; per track, the handler (vide, soun), the display
// size from tkhd, and the frame rate from the sample count over the media duration.
export function mp4Info(fd, size) {
  const boxes = (start, end) => {
    const out = []
    for (let pos = start; pos + 8 <= end;) {
      const h = readAt(fd, pos, 16)
      if (h.length < 8) break
      let len = h.readUInt32BE(0)
      let head = 8
      if (len === 1) { len = Number(h.readBigUInt64BE(8)); head = 16 } else if (len === 0) len = end - pos
      if (len < head || pos + len > end) break
      out.push({ type: h.toString('latin1', 4, 8), start: pos + head, end: pos + len })
      pos += len
    }
    return out
  }
  const find = (list, type) => list.find((b) => b.type === type)
  const top = boxes(0, size)
  if (!find(top, 'ftyp') && !find(top, 'moov')) return null
  const moov = find(top, 'moov')
  if (!moov) return { type: 'video', error: 'no moov box (an unfinished or damaged file)' }
  const inMoov = boxes(moov.start, moov.end)
  const timing = (box) => {
    const b = readAt(fd, box.start, 32)
    return b[0] === 1 ? { scale: b.readUInt32BE(20), dur: Number(b.readBigUInt64BE(24)) } : { scale: b.readUInt32BE(12), dur: b.readUInt32BE(16) }
  }
  const mvhd = find(inMoov, 'mvhd')
  const t = mvhd ? timing(mvhd) : { scale: 0, dur: 0 }
  const info = { type: 'video', seconds: t.scale ? t.dur / t.scale : 0, audio: false, width: 0, height: 0, fps: 0 }
  for (const trak of inMoov.filter((b) => b.type === 'trak')) {
    const parts = boxes(trak.start, trak.end)
    const mdia = find(parts, 'mdia')
    if (!mdia) continue
    const inMdia = boxes(mdia.start, mdia.end)
    const hdlr = find(inMdia, 'hdlr')
    const handler = hdlr ? readAt(fd, hdlr.start + 8, 4).toString('latin1') : ''
    if (handler === 'soun') info.audio = true
    if (handler !== 'vide' || info.width) continue
    const tkhd = find(parts, 'tkhd')
    if (tkhd) {
      const v1 = readAt(fd, tkhd.start, 1)[0] === 1
      const wh = readAt(fd, tkhd.start + (v1 ? 88 : 76), 8)
      info.width = Math.round(wh.readUInt32BE(0) / 65536)
      info.height = Math.round(wh.readUInt32BE(4) / 65536)
    }
    const mdhd = find(inMdia, 'mdhd')
    const minf = find(inMdia, 'minf')
    const stbl = minf && find(boxes(minf.start, minf.end), 'stbl')
    const stsz = stbl && find(boxes(stbl.start, stbl.end), 'stsz')
    if (mdhd && stsz) {
      const m = timing(mdhd)
      const samples = readAt(fd, stsz.start + 8, 4).readUInt32BE(0)
      if (m.dur) info.fps = samples / (m.dur / m.scale)
    }
  }
  return info
}

export function mediaInfo(file) {
  const size = statSync(file).size
  const fd = openSync(file, 'r')
  try {
    const ext = extname(file).toLowerCase()
    if (ext === '.png') return pngInfo(fd, size)
    if (ext === '.jpg' || ext === '.jpeg') return jpegInfo(fd, size)
    if (VIDEO.includes(ext)) return mp4Info(fd, size)
    return null
  } finally {
    closeSync(fd)
  }
}

// ---- the checks ----

export function checkStore(root) {
  const findings = []
  const files = []
  const say = (level, file, msg) => findings.push({ level, file: file ? relative(root, file) : '', msg })
  const platforms = ['app-store', 'play'].filter((p) => existsSync(join(root, p)))
  if (!platforms.length) say('error', null, 'no app-store/ or play/ folder here')

  for (const [name, p] of Object.entries(PRESETS)) {
    const platform = (p.dir ?? p.file ?? '').split('/')[0]
    if (!platforms.includes(platform)) continue
    const exts = p.kind === 'video' ? VIDEO : p.png ? ['.png'] : STILL
    let list = []
    if (p.dir) {
      const dir = join(root, p.dir)
      list = existsSync(dir) ? readdirSync(dir).filter((f) => !f.startsWith('.')).sort().map((f) => join(dir, f)).filter((f) => statSync(f).isFile()) : []
      for (const f of list) {
        const ext = extname(f).toLowerCase()
        if (!exts.includes(ext) && ![...STILL, ...VIDEO].includes(ext)) continue // scene sources, shot lists, notes
        if (!exts.includes(ext)) say('error', f, `${p.what} must be ${exts.join(', ')}`)
      }
      list = list.filter((f) => exts.includes(extname(f).toLowerCase()))
      const [min, max] = p.count
      if (list.length < min) say('error', dir, `${p.what}: ${list.length} found, at least ${min} needed`)
      if (list.length > max) say('error', dir, `${p.what}: ${list.length} found, at most ${max} allowed`)
    } else {
      list = exts.map((e) => join(root, p.file + e)).filter((f) => existsSync(f) && statSync(f).isFile())
      if (!list.length) say('warn', null, `${p.file}${exts.length > 1 ? '.png or .jpg' : '.png'} missing (${p.what})`)
      if (list.length > 1) say('error', null, `${p.file}: more than one file (${list.map((f) => relative(root, f)).join(', ')})`)
    }

    let promotable = 0
    for (const f of list) {
      const bytes = statSync(f).size
      let info
      try { info = mediaInfo(f) } catch (e) { info = { error: e.message } }
      files.push({ file: relative(root, f), preset: name, bytes, ...info })
      if (!info) { say('error', f, 'not a readable PNG, JPEG or MP4 (the extension and the contents disagree?)'); continue }
      if (info.error) { say('error', f, info.error); continue }
      const want = p.sides ? `sides ${p.sides[0]} to ${p.sides[1]} px, long side at most ${p.ratio} times the short` : `${p.width}x${p.height}${p.landscape ? ` or ${p.height}x${p.width}` : ''}`
      const fit = fits(p, info.width, info.height)
      if (!fit) say('error', f, `${info.width}x${info.height}; ${p.what} must be ${want}`)
      if (p.alpha === false && info.alpha) say('error', f, 'has an alpha channel; the store wants none (render.mjs --preset flattens it)')
      if (p.maxBytes && bytes > p.maxBytes) say('error', f, `${(bytes / 1024 / 1024).toFixed(1)} MB; the limit is ${(p.maxBytes / 1024 / 1024).toFixed(0)} MB`)
      if (p.promote && fit && Math.min(info.width, info.height) >= 1080) promotable++
      if (p.kind === 'video') {
        const [lo, hi] = p.seconds
        if (info.seconds < lo || info.seconds > hi) say('error', f, `${info.seconds.toFixed(1)} s; an app preview runs ${lo} to ${hi} s`)
        if (!info.audio) say('error', f, 'no audio track; Apple asks for stereo AAC (conform.mjs adds a silent one)')
        if (info.fps > p.fps + 0.5) say('error', f, `${info.fps.toFixed(1)} fps; at most ${p.fps}`)
      }
    }
    if (p.promote && list.length && promotable < p.promote) {
      say('warn', join(root, p.dir), `${promotable} of ${list.length} at 1080 px or more; Play wants at least ${p.promote} to feature the app in recommendations`)
    }
  }
  return { findings, files }
}

// ---- command line ----

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const argv = process.argv.slice(2)
  const json = argv.includes('--json')
  const root = resolve(argv.find((a) => !a.startsWith('--')) ?? 'store')
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    console.error(`No store folder at ${root}. Usage: node check-store.mjs [store dir] [--json]`)
    process.exit(2)
  }
  const { findings, files } = checkStore(root)
  if (json) console.log(JSON.stringify({ root, findings, files }, null, 2))
  else {
    for (const f of files) {
      const what = f.type === 'video' ? `${f.width}x${f.height} ${f.seconds?.toFixed(1)} s ${f.fps?.toFixed(0)} fps${f.audio ? ' audio' : ''}` : `${f.width}x${f.height}${f.alpha ? ' alpha' : ''}`
      console.log(`file  ${f.file}  ${f.width ? what : ''}  ${(f.bytes / 1024).toFixed(0)} KB`)
    }
    for (const f of findings) console.log(`${f.level.padEnd(5)} ${f.file ? f.file + ': ' : ''}${f.msg}`)
    const e = findings.filter((f) => f.level === 'error').length
    const w = findings.length - e
    console.log(`${files.length} files, ${e} error${e === 1 ? '' : 's'}, ${w} warning${w === 1 ? '' : 's'}`)
  }
  process.exit(findings.some((f) => f.level === 'error') ? 1 : 0)
}
