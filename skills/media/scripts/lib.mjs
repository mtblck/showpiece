// Adapted from mtblck/front-door skills/media/scripts/lib.mjs.
// Shared helpers for render.mjs, capture.mjs and conform.mjs (not check-store.mjs, which stays zero-dependency).

import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { renameSync } from 'node:fs'

// Splits argv into positionals and --options. Options named in `valued` take the next word as their value.
export function parseArgs(argv, valued) {
  const out = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('--')) out._.push(a)
    else if (valued.includes(a)) out[a.slice(2)] = argv[++i]
    else out[a.slice(2)] = true
  }
  return out
}

export function needFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' })
  } catch {
    console.error('FFmpeg not found. Install it (apt install ffmpeg, brew install ffmpeg) and run again.')
    process.exit(2)
  }
}

// Playwright from the project, then from a global install. Claude's cloud sandbox has it globally.
export async function loadPlaywright() {
  for (const from of [process.cwd() + '/', import.meta.url]) {
    try {
      return createRequire(from)('playwright')
    } catch {}
  }
  try {
    const root = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim()
    return createRequire(root + '/')('playwright')
  } catch {}
  console.error('Playwright not found. Run `npm i -D playwright && npx playwright install chromium`, or use an environment that has it.')
  process.exit(2)
}

const ff = (args) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] })

// A palette built from the clip itself and no dithering: flat illustration and UI stay clean, and only the
// rectangle that changed is stored for each frame, which keeps the file small.
export function encodeGif(input, fps, out, filters = '') {
  const pre = filters ? filters + ',' : ''
  const inArgs = input.endsWith('.txt') ? ['-f', 'concat', '-safe', '0', '-i', input] : ['-framerate', String(fps), '-i', input]
  ff([...inArgs, '-vf', `${pre}fps=${fps},split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`, '-loop', '0', out])
}

// H.264 in yuv420p plays in every browser; GitHub recommends H.264 for uploaded video.
export function encodeMp4(input, fps, out, filters = '') {
  const pre = filters ? filters + ',' : ''
  const inArgs = input.endsWith('.txt') ? ['-f', 'concat', '-safe', '0', '-i', input] : ['-framerate', String(fps), '-i', input]
  ff([...inArgs, '-vf', `${pre}fps=${fps},scale=trunc(iw/2)*2:trunc(ih/2)*2`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', out])
}

// Rewrites a PNG in place as 24-bit RGB with no alpha channel, which the App Store and Google Play require.
export function flattenPng(file) {
  const tmp = file.replace(/\.png$/i, '') + '.rgb.png'
  ff(['-i', file, '-pix_fmt', 'rgb24', tmp])
  renameSync(tmp, file)
}

// Duration in seconds and whether there is an audio stream, from ffprobe (installed with FFmpeg).
export function probe(file) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height', '-of', 'json', file], { encoding: 'utf8' })
  const j = JSON.parse(out)
  const video = j.streams.find((s) => s.codec_type === 'video')
  return { seconds: Number(j.format?.duration ?? 0), audio: j.streams.some((s) => s.codec_type === 'audio'), width: video?.width ?? 0, height: video?.height ?? 0 }
}

// An App Store app preview: the recording fitted inside width x height (padded with `pad`, never stretched),
// at most `fps`, H.264 High profile level 4.0 at about 11 Mbps, and stereo 256 kbps AAC at 48 kHz. Apple's
// spec asks for an audio track, so a recording without sound gets a silent one.
export function encodePreview(input, out, { width, height, fps, start, seconds, pad, audio }) {
  const vf = `fps=${fps},scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=${pad},setsar=1`
  const inArgs = ['-ss', String(start), '-t', String(seconds), '-i', input]
  const sound = audio ? ['-map', '0:v:0', '-map', '0:a:0'] : ['-f', 'lavfi', '-t', String(seconds), '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000', '-map', '0:v:0', '-map', '1:a:0']
  ff([...inArgs, ...sound, '-vf', vf, '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '4.0', '-pix_fmt', 'yuv420p',
    '-b:v', '11M', '-maxrate', '12M', '-bufsize', '24M', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2', '-shortest', '-movflags', '+faststart', out])
}
