import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verify, verifyDir, looksBlank, pngSize } from '../verify.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

// A valid PNG header for w x h, padded to `bytes` in all. Only the header and the size are read.
function png(w, h, bytes) {
  const head = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(head);
  head.writeUInt32BE(13, 8); head.write('IHDR', 12, 'latin1'); head.writeUInt32BE(w, 16); head.writeUInt32BE(h, 20);
  return Buffer.concat([head, zlib.deflateSync(Buffer.alloc(8)), Buffer.alloc(Math.max(0, bytes - 60))]);
}
const real = png(1440, 900, 200000);
const flat = png(1440, 900, 4000);
const home = (over = {}) => ({ url: 'https://site.example/', failed: [], desktop: { title: 'Studio Example', h1: ['We make things'] }, ...over });
const summary = [{ page: 'home' }, { page: 'work' }, { page: '404' }];

test('a real site passes, and a flat frame is told from a heavy one', () => {
  assert.deepEqual(pngSize(real), { width: 1440, height: 900 });
  assert.equal(looksBlank(real), false);
  assert.equal(looksBlank(flat), true);
  assert.equal(looksBlank(Buffer.from('not a png')), true);
  assert.deepEqual(verify({ summary, home: home(), frames: { 'd-01-hero': real, 'm-01-hero': real } }), { ok: true, problems: [], warnings: [] });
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
