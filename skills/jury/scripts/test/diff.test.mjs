import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { compareReports, pairPages, markdown } from '../diff.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const report = (o = {}) => ({
  errors: [], failed: [],
  mobile: { vitals: { lcpMs: o.lcp ?? 1200, inpMs: 80, cls: o.cls ?? 0.01 }, scrollFps: { fps: 60 }, overflowX: false, smallTargets: [] },
  landscape: { overflowX: o.overflow ?? false, h1Visible: true },
  a11y: { serious: o.axe ?? 0 },
});

test('reports what moved and leaves run-to-run noise out', () => {
  assert.deepEqual(compareReports(report(), report({ lcp: 1250, cls: 0.015 })), []);
  const rows = compareReports(report({ lcp: 4200, axe: 3 }), report({ lcp: 1800, axe: 1, overflow: true }));
  const by = Object.fromEntries(rows.map((r) => [r.field, r.verdict]));
  assert.equal(by['phone LCP ms'], 'better');
  assert.equal(by['serious axe violations'], 'better');
  assert.equal(by['sideways scroll (any phone)'], 'worse');
  assert.equal(by['phone visitor score'], 'better');
  assert.equal(compareReports({ ...report(), keyboard: { skipLinkFirst: true } }, report())[0].verdict, 'not measured now');
  const md = markdown([{ page: 'work', rows: compareReports({ ...report(), keyboard: { skipLinkFirst: true } }, report()), images: [], strips: [] }], { threshold: 0.5, images: false });
  assert.match(md, /home page only/);
});

test('pairs crawl pages and writes the numbers-only report without Playwright', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'diff-'));
  for (const [where, r] of [['.before/home', report({ lcp: 5000 })], ['home', report()], ['404', report()]]) {
    fs.mkdirSync(path.join(dir, where), { recursive: true });
    fs.writeFileSync(path.join(dir, where, 'report.json'), JSON.stringify(r));
  }
  const pages = pairPages(path.join(dir, '.before'), dir);
  assert.deepEqual(pages.map((p) => p.page), ['home']);
  const md = markdown(pages.map((p) => ({ ...p, rows: compareReports(p.before, p.after), images: [], strips: [] })), { threshold: 0.5, images: false });
  assert.match(md, /phone LCP ms \| 5000 \| 1200 \| better/);
  fs.writeFileSync(path.join(dir, 'home', 'd-80-motion-intro.png'), '')
  fs.writeFileSync(path.join(dir, '.before', 'home', 'd-90-a.png'), '')
  const r = spawnSync(process.execPath, [path.join(here, '../diff.mjs'), dir, '--no-images'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const written = fs.readFileSync(path.join(dir, '.diff', 'diff.md'), 'utf8');
  assert.match(written, /New in this run \(nothing to compare with\): d-80-motion-intro\.png/);
  assert.match(written, /Only in the earlier run: d-90-a\.png/);
  const none = spawnSync(process.execPath, [path.join(here, '../diff.mjs'), path.join(dir, 'home')], { encoding: 'utf8' });
  assert.equal(none.status, 1);
  assert.match(none.stderr, /No earlier evidence/);
});
