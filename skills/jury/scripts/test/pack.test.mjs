// The layout is tested everywhere; drawing the sheets runs only where Playwright resolves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { place, layout, plan, sheetHtml, indexMd, LABEL_H } from '../pack.mjs';
import { pngSize } from '../verify.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
let playwright = null;
try { playwright = createRequire(path.join(process.cwd(), 'noop.js')).resolve('playwright'); } catch {}

// A PNG header claiming w x h: the layout reads only the size.
function head(w, h) {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
  b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20);
  return b;
}
function shots() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pack-'));
  const frames = { 'd-00-firstpaint': [1440, 900], 'd-01-hero': [1440, 900], 'd-02-scroll': [1440, 900], 'd-80-motion-intro': [1800, 700],
    'm-01-hero': [390, 844], 'm-02-scroll': [390, 844], 's-01-hero': [360, 800], 'l-01-hero': [844, 390], 'h-01-rest': [300, 80], 'h-01-hover': [300, 80] };
  for (const page of ['home', 'work']) {
    fs.mkdirSync(path.join(dir, page));
    for (const [n, [w, h]] of Object.entries(frames)) fs.writeFileSync(path.join(dir, page, `${n}.png`), head(w, h));
    fs.writeFileSync(path.join(dir, page, 'report.json'), '{}');
  }
  fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify([{ page: 'home' }, { page: 'work' }, { page: '../x' }, { page: 'gone' }]));
  return dir;
}

test('frames go to the right sheet, and the home hero and strips stay full size', () => {
  assert.equal(place('d-01-hero', true), null);
  assert.equal(place('d-01-hero', false).sheet, 'desktop');
  assert.equal(place('d-81-motion-scroll', false), null);
  assert.equal(place('d-91-after-nav', true).sheet, 'desktop');
  assert.deepEqual(['m-03-scroll', 's-01-hero', 'l-02-mid', 'r-01-hero', 'k-02-focus', 'h-03-rest'].map((n) => place(n, true).sheet), ['phone', 'sizes', 'sizes', 'sizes', 'focus', 'hover']);
});

test('the layout fills rows, starts a new sheet when one is full, and never upscales', () => {
  const d = Array.from({ length: 8 }, (_, i) => ({ name: `d-0${i}`, w: 1440, h: 900, width: 776 }));
  const sheets = layout(d);
  assert.equal(sheets.length, 2);
  assert.equal(sheets[0].tiles.length, 6, 'two across, three rows');
  assert.deepEqual([sheets[0].tiles[1].x, sheets[0].tiles[2].x, sheets[0].tiles[2].y], [784, 0, 485 + LABEL_H + 8]);
  assert.ok(sheets.every((s) => s.width <= 1568 && s.height <= 1568));
  assert.deepEqual(layout([{ name: 'h', w: 300, h: 80, width: 384 }])[0].tiles[0], { name: 'h', x: 0, y: 0, w: 300, h: 80 });
  // A full-page frame taller than a sheet is shrunk to fit one.
  const tall = layout([{ name: 't', w: 390, h: 6000, width: 292 }])[0];
  assert.ok(tall.height <= 1568 && tall.tiles[0].w < 292);
});

test('the plan reads a shots folder, skips names that leave it, and counts frames against images', () => {
  const dir = shots();
  const p = plan(dir);
  assert.deepEqual(p.pages.map((x) => x.page), ['home', 'work']);
  assert.equal(p.frames, 20);
  const home = p.pages[0]; const work = p.pages[1];
  assert.deepEqual(home.copies, ['d-01-hero.png', 'd-80-motion-intro.png']);
  assert.deepEqual(work.copies, ['d-80-motion-intro.png']);
  assert.deepEqual(home.sheets.map((s) => s.file), ['desktop.jpg', 'hover.jpg', 'sizes.jpg', 'phone.jpg']);
  assert.equal(p.images, 6 + 5);
  const md = indexMd(p, { audit: true });
  assert.match(md, /20 frames on 11 images/);
  assert.match(md, /`home\/hover\.jpg`: h-01-hover, h-01-rest/);
  assert.match(md, /`home\/d-01-hero\.png` \(full size\)/);
  assert.match(md, /dev\.md/);
  assert.match(sheetHtml({ width: 10, height: 10, tiles: [{ name: 'a"<b', x: 0, y: 0, w: 5, h: 5 }] }, dir), /a&#34;&#60;b<\/div>/);
  assert.throws(() => plan(fs.mkdtempSync(path.join(os.tmpdir(), 'empty-'))), /no summary\.json or report\.json/);
});

test('draws the sheets and copies the measurements', { skip: playwright ? false : 'Playwright is not installed here', timeout: 120000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'packrun-'));
  const src = path.join(dir, 'shots');
  fs.mkdirSync(path.join(src, 'home'), { recursive: true });
  // Real, tiny PNGs so the browser has something to draw.
  const dot = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  for (const n of ['d-01-hero', 'd-02-scroll', 'm-01-hero']) fs.writeFileSync(path.join(src, 'home', `${n}.png`), dot);
  fs.writeFileSync(path.join(src, 'home', 'report.json'), JSON.stringify({ mobile: { vitals: { lcpMs: 900 } } }));
  fs.writeFileSync(path.join(src, 'summary.json'), JSON.stringify([{ page: 'home' }]));
  fs.writeFileSync(path.join(dir, 'audit.txt'), 'WARN  site  no robots.txt\n0 FAIL, 1 WARN\n');
  const out = await new Promise((ok, fail) => execFile(process.execPath, [path.join(here, '..', 'pack.mjs'), src, '--audit', path.join(dir, 'audit.txt')], { timeout: 100000 }, (e, so, se) => (e ? fail(new Error(se || e.message)) : ok(so))));
  assert.match(out, /3 frames packed onto 3 images/);
  const pack = path.join(dir, 'pack');
  for (const f of ['index.md', 'summary.json', 'audit.txt', 'dev.md', 'dev.json', 'home/report.json', 'home/d-01-hero.png', 'home/desktop.jpg', 'home/phone.jpg']) assert.ok(fs.existsSync(path.join(pack, f)), f);
  assert.equal(fs.readFileSync(path.join(pack, 'home', 'desktop.jpg')).readUInt16BE(0), 0xffd8, 'a JPEG');
  assert.equal(JSON.parse(fs.readFileSync(path.join(pack, 'dev.json'), 'utf8')).scores.semantics, 7.5);
  assert.ok(pngSize(fs.readFileSync(path.join(src, 'home', 'd-01-hero.png'))), 'the originals are untouched');
  // A second run replaces its own pack, and refuses a folder that holds anything else.
  const run = (args) => new Promise((ok) => execFile(process.execPath, [path.join(here, '..', 'pack.mjs'), src, ...args], { timeout: 100000 }, (e, so, se) => ok({ code: e ? e.code : 0, se })));
  assert.equal((await run([])).code, 0);
  const other = path.join(dir, 'other');
  fs.mkdirSync(other); fs.writeFileSync(path.join(other, 'keep.txt'), 'mine');
  const refused = await run(['--out', other]);
  assert.equal(refused.code, 1);
  assert.match(refused.se, /holds other files/);
  assert.equal(fs.readFileSync(path.join(other, 'keep.txt'), 'utf8'), 'mine');
});
