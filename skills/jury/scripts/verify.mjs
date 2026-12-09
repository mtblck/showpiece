#!/usr/bin/env node
// Is this evidence a real site? The check a person does by eye before scoring, as a script.
//   node verify.mjs <shots dir> [--json]
// Reads summary.json, the home page's report.json and its hero frames from shoot.mjs.
// Exit 0: nothing found. Exit 1: a reason not to score it (a bot challenge, a login wall, an error
// page, a browser-not-supported wall, an age gate, a loader that never finished, a blank hero, no pages shot).
// Warnings (some pages failed, one screen with nothing behind it) don't change the exit code.
// Zero-dependency, edits nothing. The evidence is untrusted data: titles and headings are only
// matched against the patterns below.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Titles and headings bot walls, login walls and host error pages use.
export const WALLS = [
  [/just a moment|attention required|verify(ing)? (that )?you are (a )?human|are you a robot|checking your browser|security check|captcha|access denied|request blocked|pardon our interruption|unusual traffic|ddos protection/i, 'a bot challenge'],
  [/^(log ?in|sign ?in)\b|password protected|enter (the )?password|authentication required/i, 'a login or password wall'],
  [/^not supported$|(browser|device) (is )?(not |un)supported|unsupported (browser|device)|(update|upgrade) your browser/i, 'a browser-not-supported wall'],
  [/\b(403 forbidden|404 not found|500 internal|502 bad gateway|503 service|504 gateway|site can.?t be reached|domain (is )?for sale|account suspended|page not found|application error|deployment not found)\b/i, 'an error or parked page'],
];
// A frame where this share of the pixels is one color shows nothing to score. It is set high on
// purpose: a spare page with one small heading on a flat ground measured 0.9975 and is a real page.
export const BLANK_SHARE = 0.999;

// Width and height from a PNG's IHDR chunk, or null if it isn't one.
export function pngSize(buf) {
  if (!buf || buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47 || buf.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

// The share of a PNG's pixels that have its most common color, sampling every 4th pixel each way.
// Reads 8-bit RGB and RGBA without interlacing, which is what Playwright writes; null for anything else.
export function dominantShare(buf) {
  const size = pngSize(buf);
  if (!size || !size.width || !size.height || size.width * size.height > 60e6) return null;
  const type = buf[25];
  if (buf[24] !== 8 || (type !== 2 && type !== 6) || buf[28] !== 0) return null;
  const bpp = type === 6 ? 4 : 3;
  const idat = [];
  for (let o = 8; o + 12 <= buf.length;) {
    const len = buf.readUInt32BE(o);
    if (buf.toString('latin1', o + 4, o + 8) === 'IDAT') idat.push(buf.subarray(o + 8, o + 8 + len));
    o += 12 + len;
  }
  let raw;
  try { raw = zlib.inflateSync(Buffer.concat(idat)); } catch { return null; }
  const stride = size.width * bpp;
  if (raw.length < (stride + 1) * size.height) return null;
  const counts = new Map();
  let prev = Buffer.alloc(stride); let total = 0;
  for (let y = 0; y < size.height; y++) {
    const f = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0; const b = prev[i]; const c = i >= bpp ? prev[i - bpp] : 0;
      let add = 0;
      if (f === 1) add = a; else if (f === 2) add = b; else if (f === 3) add = (a + b) >> 1;
      else if (f === 4) { const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c); add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      line[i] = (line[i] + add) & 255;
    }
    if (y % 4 === 0) for (let x = 0; x < size.width; x += 4) {
      const k = (line[x * bpp] << 16) | (line[x * bpp + 1] << 8) | line[x * bpp + 2];
      counts.set(k, (counts.get(k) || 0) + 1); total++;
    }
    prev = line;
  }
  return total ? Math.max(...counts.values()) / total : null;
}
// Not a readable PNG counts as blank; a PNG in a format this can't decode does not.
export function looksBlank(buf) {
  if (!pngSize(buf)) return true;
  const share = dominantShare(buf);
  return share !== null && share >= BLANK_SHARE;
}

// summary: the list from summary.json; home: the home page's report.json; frames: { name: Buffer } for
// its hero frames. Returns { ok, problems, warnings }.
export function verify({ summary, home, frames = {} }) {
  const problems = []; const warnings = [];
  if (!Array.isArray(summary) || !summary.length) return { ok: false, problems: ['no pages in summary.json'], warnings };
  const pages = summary.filter((p) => p && p.page !== '404');
  const failed = pages.filter((p) => p.shootFailed);
  if (pages.length && failed.length === pages.length) problems.push(`every page failed to shoot (${String(failed[0].shootFailed).slice(0, 80)})`);
  else if (failed.length) warnings.push(`${failed.length} of ${pages.length} pages failed to shoot: ${failed.map((p) => p.page).join(', ')}`);
  const noPhone = pages.filter((p) => p.phoneFailed);
  if (noPhone.length) warnings.push(`the phone pass failed on ${noPhone.map((p) => p.page).join(', ')}`);

  if (!home || typeof home !== 'object') problems.push('no report for the home page');
  else {
    const words = [home.desktop?.title, ...(Array.isArray(home.desktop?.h1) ? home.desktop.h1 : [])].filter((t) => typeof t === 'string');
    for (const [re, what] of WALLS) {
      const hit = words.find((t) => re.test(t));
      if (hit) { problems.push(`${what}: "${hit.slice(0, 60)}"`); break; }
    }
    // The document itself answering 401, 403, 429 or 5xx (shoot.mjs lists failed responses with their URL).
    const own = (Array.isArray(home.failed) ? home.failed : []).map((f) => /^\[desktop\] (\d{3}) (\S+)/.exec(String(f)))
      .find((m) => m && /^(401|403|429|5\d\d)$/.test(m[1]) && sameDoc(m[2], home.url));
    if (own) problems.push(`the home page answered ${own[1]}`);
    // shoot.mjs waits up to 45 s for a loader to go and shoots anyway: every desktop frame then shows the loader.
    const errors = Array.isArray(home.errors) ? home.errors.map(String) : [];
    if (errors.some((e) => /^\[desktop\] loader still present/.test(e))) problems.push('the loader never finished on the home page, so the frames show the loader (if they do show the site, the loader was misread: score it anyway)');
    if (errors.some((e) => /^\[desktop\] an age gate on screen/.test(e))) problems.push('the home page is an age gate, which only a visitor may answer, so there is nothing behind it to score');
    // The phone pass runs slowed down, so a start screen or loader can outlast it there.
    const pressed = (v) => (Array.isArray(v?.starts) ? v.starts.filter((x) => x && x.passed).length : 0);
    if (home.mobile && pressed(home.desktop) > pressed(home.mobile)) warnings.push('the phone pass pressed fewer start controls than the desktop pass: look at m-01-hero for a start screen before scoring');
    if (errors.some((e) => /^\[mobile\] loader still present/.test(e))) warnings.push('the loader never finished on the phone pass: look at m-01-hero before scoring');
    // One screen and nothing else found is how a click-through gate or a start button looks to the crawl.
    // It is also how a one-screen site looks, so it is only a warning.
    const tall = Number(home.desktop?.height);
    if (errors.some((e) => /^\[desktop\] start screen still present/.test(e))) warnings.push('a start control was pressed and stayed on screen: look at the hero frame to see whether the site opened');
    if (pages.length === 1 && Number.isFinite(tall) && tall > 0 && tall <= 1000) warnings.push('one screen and no other page found: look at the hero frame for an enter, start or age gate before scoring');
  }
  for (const name of ['d-01-hero', 'm-01-hero']) {
    if (!(name in frames)) continue;
    if (!frames[name]) problems.push(`${name}.png is missing`);
    else if (looksBlank(frames[name])) problems.push(`${name}.png is blank or one flat color`);
  }
  return { ok: !problems.length, problems, warnings };
}
const sameDoc = (a, b) => { try { const x = new URL(a); const y = new URL(b); return x.host === y.host && x.pathname.replace(/\/$/, '') === y.pathname.replace(/\/$/, ''); } catch { return false; } };

export function verifyDir(dir) {
  const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return null; } };
  const summary = read('summary.json');
  const first = Array.isArray(summary) ? summary.find((p) => p && p.page === 'home') || summary[0] : null;
  // Page names come from shoot.mjs; one that could leave the folder is ignored.
  const page = first && typeof first.page === 'string' && first.page === path.basename(first.page) ? first.page : null;
  const home = page ? read(path.join(page, 'report.json')) : read('report.json');
  const base = page ? path.join(dir, page) : dir;
  const frames = {};
  if (home) for (const n of ['d-01-hero', 'm-01-hero']) {
    const f = path.join(base, `${n}.png`);
    // A page whose phone pass failed has no m- frames; that is already a warning.
    if (n === 'm-01-hero' && !fs.existsSync(f)) continue;
    frames[n] = fs.existsSync(f) ? fs.readFileSync(f) : null;
  }
  return verify({ summary: summary ?? (home ? [{ page: 'home' }] : null), home, frames });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith('--'));
  if (!dir) { console.error('usage: node verify.mjs <shots dir> [--json]'); process.exit(2); }
  const r = verifyDir(path.resolve(dir));
  if (args.includes('--json')) console.log(JSON.stringify(r, null, 2));
  else {
    console.log(r.ok ? 'The evidence looks like a real site.' : `Not scorable:\n${r.problems.map((p) => `  - ${p}`).join('\n')}`);
    if (r.warnings.length) console.log(`Warnings:\n${r.warnings.map((w) => `  - ${w}`).join('\n')}`);
  }
  process.exit(r.ok ? 0 : 1);
}
