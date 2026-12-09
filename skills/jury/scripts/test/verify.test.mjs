import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verify, verifyDir, looksBlank, pngSize, dominantShare } from '../verify.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

// An RGB PNG of w x h: one flat color, with `marks` of its rows drawn in another (every filter type used).
function png(w, h, marks = 0) {
  const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length); o.write(t, 4, 'latin1'); d.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length); return o; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const rows = [];
  let prev = Buffer.alloc(w * 3);
  for (let y = 0; y < h; y++) {
    const px = Buffer.alloc(w * 3, y < marks ? 200 : 17);
    const f = y % 5; const line = Buffer.alloc(w * 3);
    for (let i = 0; i < px.length; i++) {
      const a = i >= 3 ? px[i - 3] : 0; const b = prev[i]; const c = i >= 3 ? prev[i - 3] : 0;
      const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c);
      const sub = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      line[i] = (px[i] - sub) & 255;
    }
    rows.push(Buffer.from([f]), line); prev = px;
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}
const real = png(400, 300, 60);
const flat = png(400, 300, 0);
const home = (over = {}) => ({ url: 'https://site.example/', failed: [], desktop: { title: 'Studio Example', h1: ['We make things'] }, ...over });
const summary = [{ page: 'home' }, { page: 'work' }, { page: '404' }];

test('a real site passes, and a flat frame is told from a heavy one', () => {
  assert.deepEqual(pngSize(real), { width: 400, height: 300 });
  assert.equal(dominantShare(real), 0.8);
  assert.equal(dominantShare(flat), 1);
  assert.equal(looksBlank(real), false);
  assert.equal(looksBlank(png(400, 300, 1)), false, 'one line on a flat ground is a spare page, not a blank one');
  assert.equal(looksBlank(flat), true);
  assert.equal(looksBlank(Buffer.from('not a png')), true);
  assert.deepEqual(verify({ summary, home: home(), frames: { 'd-01-hero': real, 'm-01-hero': real } }), { ok: true, problems: [], warnings: [] });
});

test('a browser wall and a stuck loader are not scorable, and a lone screen is a warning', () => {
  const run = (h, sum = summary) => verify({ summary: sum, home: h, frames: { 'd-01-hero': real } });
  assert.match(run(home({ desktop: { title: 'Not Supported', h1: [] } })).problems.join(), /browser-not-supported wall/);
  assert.match(run(home({ desktop: { title: 'Studio', h1: ['Your browser is not supported'] } })).problems.join(), /browser-not-supported wall/);
  assert.equal(run(home({ desktop: { title: 'Formats not supported by print', h1: [] } })).ok, true);
  assert.match(run(home({ errors: ['[desktop] loader still present after 8s'] })).problems.join(), /loader never finished/);
  // A loader that only hung on the throttled phone leaves the desktop frames good.
  assert.equal(run(home({ errors: ['[mobile] loader still present after 20s'] })).ok, true);
  assert.match(run(home({ errors: ['[mobile] loader still present after 90s'] })).warnings.join(), /loader never finished on the phone/);
  // An age gate is the visitor's to answer; a start screen the phone pass did not get past is a warning.
  assert.match(run(home({ errors: ["[desktop] an age gate on screen: it is the visitor's to answer, so nothing behind it was shot"] })).problems.join(), /age gate/);
  const half = run(home({ desktop: { title: 'Planet', h1: [], height: 5200, starts: [{ text: 'start', passed: true }] }, mobile: { starts: [] } }));
  assert.equal(half.ok, true);
  assert.match(half.warnings.join(), /phone pass pressed fewer start controls/);
  assert.deepEqual(run(home({ desktop: { title: 'Planet', h1: [], height: 5200, starts: [{ text: 'start', passed: true }] }, mobile: { starts: [{ text: 'start', passed: true }] } })).warnings, []);
  const gate = run(home({ desktop: { title: 'Planet', h1: [], height: 900 } }), [{ page: 'home' }, { page: '404' }]);
  assert.equal(gate.ok, true);
  assert.match(gate.warnings.join(), /one screen and no other page/);
  assert.deepEqual(run(home({ desktop: { title: 'Planet', h1: [], height: 5200 } }), [{ page: 'home' }, { page: '404' }]).warnings, []);
  assert.deepEqual(run(home({ desktop: { title: 'Planet', h1: [], height: 900 } })).warnings, []);
});

test('bot walls, login walls, error pages and blocked documents are named', () => {
  const why = (h, frames = { 'd-01-hero': real }) => verify({ summary, home: h, frames }).problems.join('; ');
  assert.match(why(home({ desktop: { title: 'Just a moment...', h1: [] } })), /bot challenge/);
  assert.match(why(home({ desktop: { title: 'Studio', h1: ['Verify you are human'] } })), /bot challenge/);
  assert.match(why(home({ desktop: { title: 'Log in to Studio', h1: [] } })), /login or password wall/);
  assert.match(why(home({ desktop: { title: '502 Bad Gateway', h1: [] } })), /error or parked page/);
  assert.match(why(home({ failed: ['[desktop] 403 https://site.example'] })), /answered 403/);
  // A blocked font or tracker is not the page being blocked.
  assert.equal(why(home({ failed: ['[desktop] 403 https://cdn.example/font.woff2', '[desktop] 404 https://site.example/'] })), '');
  assert.match(why(home(), { 'd-01-hero': flat }), /d-01-hero\.png is blank/);
  assert.match(why(home(), { 'd-01-hero': null }), /d-01-hero\.png is missing/);
  assert.match(why(null), /no report for the home page/);
});

test('failed pages: all of them stops the run, some of them warns', () => {
  const all = verify({ summary: [{ page: 'home', shootFailed: 'timeout' }, { page: '404' }], home: null });
  assert.equal(all.ok, false);
  assert.match(all.problems[0], /every page failed/);
  const some = verify({ summary: [{ page: 'home' }, { page: 'work', shootFailed: 'x' }, { page: 'about', phoneFailed: 'y' }], home: home(), frames: { 'd-01-hero': real } });
  assert.equal(some.ok, true);
  assert.match(some.warnings.join('; '), /1 of 3 pages failed to shoot: work; the phone pass failed on about/);
  assert.deepEqual(verify({ summary: [], home: home() }).problems, ['no pages in summary.json']);
});

test('verifyDir and the CLI read a shots folder and ignore page names that leave it', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-'));
  fs.mkdirSync(path.join(dir, 'home'));
  fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify(summary));
  fs.writeFileSync(path.join(dir, 'home', 'report.json'), JSON.stringify(home()));
  fs.writeFileSync(path.join(dir, 'home', 'd-01-hero.png'), real);
  assert.equal(verifyDir(dir).ok, true);
  const cli = spawnSync(process.execPath, [path.join(here, '../verify.mjs'), dir], { encoding: 'utf8' });
  assert.equal(cli.status, 0);
  fs.writeFileSync(path.join(dir, 'home', 'd-01-hero.png'), flat);
  const bad = spawnSync(process.execPath, [path.join(here, '../verify.mjs'), dir, '--json'], { encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(JSON.parse(bad.stdout).problems[0], /blank/);
  fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify([{ page: '../../etc' }]));
  assert.match(verifyDir(dir).problems.join(';'), /no report for the home page/);
});
