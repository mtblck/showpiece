#!/usr/bin/env node
// Turns a screen recording (a Simulator or emulator recording, or any video) into one strip of timed
// frames, picked where the screen changes most, the same kind of strip shoot.mjs makes for websites.
//   node strip-video.mjs <recording> [--out strip.png] [--frames 12] [--width 360] [--json]
// Writes the PNG and prints { png, times, changes } (changes: FFmpeg's scene score from each picked
// frame to the next, 0 to 1). Needs FFmpeg; says so and stops if it's missing. Labels need FFmpeg's
// drawtext filter; without it the strip is drawn unlabeled and the times are only in the output.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Per-frame scene scores from `metadata=print`: [{ n, t, score }].
export function parseScores(text) {
  const out = [];
  let cur = null;
  for (const line of text.split('\n')) {
    const f = line.match(/frame:\s*(\d+)\s+pts:\s*\S+\s+pts_time:\s*([\d.]+)/);
    if (f) { cur = { n: +f[1], t: +f[2], score: 0 }; out.push(cur); continue; }
    const s = line.match(/lavfi\.scene_score=([\d.]+)/);
    if (s && cur) cur.score = +s[1];
  }
  return out;
}

// Picks n frame indexes: the frame just after each step in the cumulative change (so busy moments get
// more frames), then fills the rest where the strip has the longest gap in time. Always the first
// and the last frame. With no change at all, it spaces frames evenly in time.
export function pick(frames, n = 12) {
  if (frames.length <= n) return frames.map((_, i) => i);
  const cum = [0];
  for (let i = 1; i < frames.length; i++) cum.push(cum[i - 1] + frames[i].score);
  const total = cum.at(-1);
  const picked = new Set([0, frames.length - 1]);
  if (total > 0.01) for (let k = 1; k < n - 1; k++) picked.add(cum.findIndex((c) => c >= (total * k) / (n - 1)));
  while (picked.size < n) {
    const sorted = [...picked].sort((a, b) => a - b);
    let best = -1; let gap = -1;
    for (let j = 1; j < sorted.length; j++) {
      const g = frames[sorted[j]].t - frames[sorted[j - 1]].t;
      if (g > gap && sorted[j] - sorted[j - 1] > 1) { gap = g; best = Math.round((sorted[j] + sorted[j - 1]) / 2); }
    }
    if (best < 0) break;
    picked.add(best);
  }
  return [...picked].sort((a, b) => a - b);
}

const has = (cmd, args) => { try { execFileSync(cmd, args, { stdio: 'ignore' }); return true; } catch { return false; } };

export function strip(recording, { out, frames: n = 12, width = 360 } = {}) {
  if (!has('ffmpeg', ['-version'])) throw new Error('FFmpeg not found: install it (brew install ffmpeg) and run again.');
  if (!fs.existsSync(recording)) throw new Error(`no recording at ${recording}`);
  const png = path.resolve(out || recording.replace(/\.[^.]+$/, '') + '-strip.png');
  const meta = execFileSync('ffmpeg', ['-hide_banner', '-nostats', '-i', recording, '-an', '-vf', "select='gte(scene,0)',metadata=print:file=-", '-f', 'null', '-'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  const all = parseScores(meta);
  if (!all.length) throw new Error(`FFmpeg read no frames from ${recording}`);
  const idx = pick(all, n);
  const chosen = idx.map((i) => all[i]);
  const changes = chosen.slice(1).map((f, k) => {
    let sum = 0;
    for (let i = idx[k] + 1; i <= idx[k + 1]; i++) sum += all[i].score;
    return Math.round(Math.min(1, sum) * 1000) / 1000;
  });
  const cols = 4;
  const rows = Math.ceil(chosen.length / cols);
  const select = `select='${chosen.map((f) => `eq(n\\,${f.n})`).join('+')}'`;
  const scale = `scale=${width}:-2`;
  const label = "drawtext=text='%{eif\\:t*1000\\:d} ms':x=10:y=10:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=6";
  const tile = `tile=${cols}x${rows}:padding=8:margin=8:color=white`;
  const run = (vf) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', recording, '-an', '-vf', vf, '-fps_mode', 'vfr', '-frames:v', '1', png], { stdio: ['ignore', 'ignore', 'pipe'] });
  let labeled = true;
  try { run([select, scale, label, tile].join(',')); } catch {
    labeled = false;
    run([select, scale, tile].join(','));
  }
  return { png, labeled, frames: all.length, times: chosen.map((f) => Math.round(f.t * 100) / 100), changes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf(k); return i > -1 ? args[i + 1] : d; };
  const valued = ['--out', '--frames', '--width'];
  const rec = args.find((a, i) => !a.startsWith('--') && !valued.includes(args[i - 1]));
  if (!rec) { console.error('usage: node strip-video.mjs <recording> [--out strip.png] [--frames 12] [--width 360] [--json]'); process.exit(1); }
  const n = Math.max(2, Math.min(24, parseInt(opt('--frames', '12'), 10) || 12));
  const width = Math.max(120, Math.min(1080, parseInt(opt('--width', '360'), 10) || 360));
  try {
    const r = strip(path.resolve(rec), { out: opt('--out'), frames: n, width });
    console.log(args.includes('--json') ? JSON.stringify(r, null, 2) : `${r.png}: ${r.times.length} frames at ${r.times.join(', ')} s${r.labeled ? '' : ' (unlabeled: this FFmpeg has no drawtext)'}`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
