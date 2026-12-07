// check-store.mjs against store folders built byte by byte: PNG and JPEG headers, and MP4 box trees. No FFmpeg.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { checkStore } from '../check-store.mjs'

const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b }
const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b }
const chunk = (type, data = Buffer.alloc(0)) => Buffer.concat([u32(data.length), Buffer.from(type, 'latin1'), data, u32(0)])
// colorType 2 is RGB, 6 is RGBA.
const png = (w, h, colorType = 2, pad = 0) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', Buffer.concat([u32(w), u32(h), Buffer.from([8, colorType, 0, 0, 0])])), chunk('IDAT', Buffer.alloc(pad)), chunk('IEND')])
const jpeg = (w, h) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), u16(16), Buffer.alloc(14),
  Buffer.from([0xff, 0xc0]), u16(17), Buffer.from([8]), u16(h), u16(w), Buffer.alloc(10), Buffer.from([0xff, 0xd9])])
const box = (type, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u32(body.length + 8), Buffer.from(type, 'latin1'), body]) }
const full = (type, ...parts) => box(type, Buffer.alloc(4), ...parts) // version 0, no flags
const mp4 = ({ w, h, seconds, fps, audio }) => {
  const scale = 1000
  const mvhd = full('mvhd', u32(0), u32(0), u32(scale), u32(seconds * scale), Buffer.alloc(80))
  const tkhd = full('tkhd', Buffer.alloc(16), u32(0), Buffer.alloc(52), u32(w * 65536), u32(h * 65536))
  const mdhd = full('mdhd', u32(0), u32(0), u32(scale), u32(seconds * scale), Buffer.alloc(4))
  const hdlr = (kind) => full('hdlr', u32(0), Buffer.from(kind, 'latin1'), Buffer.alloc(13))
  const stsz = full('stsz', u32(0), u32(Math.round(seconds * fps)))
  const video = box('trak', tkhd, box('mdia', mdhd, hdlr('vide'), box('minf', box('stbl', stsz))))
  const sound = box('trak', box('mdia', mdhd, hdlr('soun')))
  return Buffer.concat([box('ftyp', Buffer.from('isom', 'latin1'), u32(512)), box('moov', mvhd, video, ...(audio ? [sound] : []))])
}

function store(files) {
  const root = mkdtempSync(join(tmpdir(), 'showpiece-store-test-'))
  for (const [path, bytes] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), bytes)
  }
  return root
}
const run = (files) => {
  const root = store(files)
  try { return checkStore(root) } finally { rmSync(root, { recursive: true, force: true }) }
}
const msgs = (r, level) => r.findings.filter((f) => f.level === level).map((f) => `${f.file}: ${f.msg}`)

test('a complete store folder passes', () => {
  const r = run({
    'app-store/iphone-6.3/01.png': png(1206, 2622),
    'app-store/iphone-6.3/02.jpg': jpeg(2622, 1206),
    'app-store/iphone-6.3/01.html': '<!-- the scene this came from is fine here -->',
    'app-store/iphone-6.9/01.png': png(1320, 2868),
    'app-store/previews/tour.mp4': mp4({ w: 886, h: 1920, seconds: 20, fps: 30, audio: true }),
    'play/phone/1.png': png(1080, 1920), 'play/phone/2.png': png(1080, 1920),
    'play/phone/3.jpg': jpeg(1080, 1920), 'play/phone/4.jpg': jpeg(1080, 2400),
    'play/feature-graphic.png': png(1024, 500),
    'play/icon.png': png(512, 512, 6),
  })
  assert.deepEqual(r.findings, [])
  assert.equal(r.files.length, 10)
  const preview = r.files.find((f) => f.type === 'video')
  assert.deepEqual([preview.width, preview.height, preview.seconds, preview.fps, preview.audio], [886, 1920, 20, 30, true])
})

test('finds wrong sizes, alpha, counts, file sizes and bad previews', () => {
  const r = run({
    'app-store/iphone-6.9/01.png': png(1290, 2796),
    'app-store/iphone-6.9/02.png': png(1320, 2868, 6),
    'app-store/previews/long.mov': mp4({ w: 886, h: 1920, seconds: 40, fps: 60, audio: false }),
    'app-store/previews/renamed.mp4': png(886, 1920),
    'play/phone/1.png': png(1080, 2700),
    'play/feature-graphic.png': png(1024, 500), 'play/feature-graphic.jpg': jpeg(1024, 500),
    'play/icon.png': png(512, 512, 6, 1024 * 1024),
  })
  const errors = msgs(r, 'error').join('\n')
  for (const want of [
    /iphone-6\.3: App Store screenshot.*0 found, at least 1 needed/,
    /iphone-6\.9\/01\.png: 1290x2796; .* must be 1320x2868 or 2868x1320/,
    /iphone-6\.9\/02\.png: has an alpha channel/,
    /long\.mov: 40\.0 s; an app preview runs 15 to 30 s/,
    /long\.mov: no audio track/,
    /long\.mov: 60\.0 fps; at most 30/,
    /renamed\.mp4: not a readable/,
    /play\/phone: .*1 found, at least 2 needed/,
    /play\/phone\/1\.png: 1080x2700; .* long side at most 2\.3 times/,
    /play\/feature-graphic: more than one file/,
    /play\/icon\.png: 1\.0 MB; the limit is 1 MB/,
  ]) assert.match(errors, want)
  assert.match(msgs(r, 'warn').join('\n'), /play\/phone: 0 of 1 at 1080 px or more/)
})

test('checks only the platforms that have a folder, and says when there are none', () => {
  const play = run({ 'play/phone/1.png': png(1080, 1920), 'play/phone/2.png': png(1080, 1920) })
  assert.ok(!play.findings.some((f) => f.file.startsWith('app-store')))
  assert.match(msgs(play, 'warn').join('\n'), /feature-graphic\.png or \.jpg missing/)
  assert.match(msgs(run({ 'notes.md': 'x' }), 'error')[0], /no app-store\/ or play\/ folder/)
})

test('a PNG with a tRNS chunk counts as having alpha', () => {
  const withTrns = Buffer.concat([png(1080, 1920).subarray(0, 33), chunk('tRNS', Buffer.alloc(6)), chunk('IDAT'), chunk('IEND')])
  const r = run({ 'play/phone/1.png': withTrns, 'play/phone/2.png': png(1080, 1920) })
  assert.match(msgs(r, 'error').join('\n'), /1\.png: has an alpha channel/)
})
