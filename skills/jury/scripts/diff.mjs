#!/usr/bin/env node
// Before and after a fix: what moved in the numbers, and which screenshots changed.
//   node diff.mjs <shots dir>                    compares <dir>/.before/<page>/ (left by shoot.mjs --pages)
//   node diff.mjs <before dir> <after dir>       compares two shoots (crawls or single pages)
//   [--out <dir>] [--threshold 0.5] [--no-images] [--json]
// Writes <out>/diff.md (default <after>/.diff/) and, for each screenshot that changed by more than
// --threshold percent of its pixels, <out>/<page>/<shot>.png: before, after, and the changed pixels in
// red, side by side. The motion strips (d-80, d-81, d-90-transition) change on every run, so they are
// listed for a look by eye, not diffed.
// The numbers part is zero-dependency. The pictures need Playwright (as shoot.mjs does); without it,
// or with --no-images, only the numbers are compared. Never edits the shots.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { phoneChecks, pageScore } from './score.mjs';

// [label, getter, better, noise]: better is 'lower', 'higher', or 'false' (a flag that should be off).
// noise is how far a number moves between two runs of an unchanged page; smaller moves aren't reported.
// Showpiece's own cuts: timings 10% or 100 ms, whichever is larger (two runs of an unchanged 7-page
// test site moved by up to 85 ms), frame rate 3 fps, CLS 0.01.
const ms = (a, b) => Math.abs(a - b) < Math.max(100, 0.1 * Math.max(a, b));
export const FIELDS = [
  ['phone visitor score', (r) => pageScore(phoneChecks(r)), 'higher'],
  ['phone LCP ms', (r) => r.mobile?.vitals?.lcpMs, 'lower', ms],
  ['phone CLS', (r) => r.mobile?.vitals?.cls, 'lower', (a, b) => Math.abs(a - b) < 0.01],
  ['phone tap ms (inpMs)', (r) => r.mobile?.vitals?.inpMs, 'lower', ms],
  ['phone scroll fps', (r) => r.mobile?.scrollFps?.fps, 'higher', (a, b) => Math.abs(a - b) < 3],
  ['phone loader ms', (r) => r.mobile?.loaderMs, 'lower', ms],
  ['desktop settled ms', (r) => r.desktop?.settledMs, 'lower', ms],
  ['sideways scroll (any phone)', (r) => {
    const f = [r.mobile?.overflowX, r.small?.overflowX, r.landscape?.overflowX].filter((x) => typeof x === 'boolean');
    return f.length ? f.some(Boolean) : undefined;
  }, 'false'],
  ['headline off landscape screen', (r) => (typeof r.landscape?.h1Visible === 'boolean' ? !r.landscape.h1Visible : undefined), 'false'],
  ['tap targets under 24 px', (r) => r.mobile?.smallTargets?.length, 'lower'],
  ['serious axe violations', (r) => r.a11y?.serious, 'lower'],
  ['hidden text, reduced motion', (r) => r.reduced?.hiddenText, 'lower'],
  ['moving under reduced motion', (r) => r.reduced?.moving, 'false'],
  ['skip link first', (r) => r.keyboard?.skipLinkFirst, 'higher'],
  ['focus stops not visible', (r) => r.keyboard?.noVisibleFocus?.length, 'lower'],
  ['primary hovers with no change', (r) => r.hover?.noHoverChange?.length, 'lower'],
  ['hovers that only change color', (r) => r.hover?.colorOnly?.length, 'lower'],
  ['console errors and failed requests', (r) => (Array.isArray(r.errors) ? r.errors.length + (r.failed?.length || 0) : undefined), 'lower'],
];

const STRIPS = /^d-(80|81|90-transition)/;
const known = (v) => v !== undefined && v !== null;

export function compareReports(before, after) {
  const rows = [];
  for (const [label, get, better, noise] of FIELDS) {
    const a = before ? get(before) : undefined;
    const b = after ? get(after) : undefined;
    if (!known(a) && !known(b)) continue;
    if (a === b) continue;
    if (noise && typeof a === 'number' && typeof b === 'number' && noise(a, b)) continue;
    let verdict = 'changed';
    if (known(a) && known(b)) {
      const x = typeof a === 'boolean' ? +a : a;
      const y = typeof b === 'boolean' ? +b : b;
      if (better === 'lower' || better === 'false') verdict = y < x ? 'better' : 'worse';
      else verdict = y > x ? 'better' : 'worse';
    } else verdict = known(b) ? 'measured now' : 'not measured now';
    rows.push({ field: label, before: known(a) ? a : null, after: known(b) ? b : null, verdict });
  }
  return rows;
}

// Pairs pages: a crawl has <page>/report.json folders, a single shoot has report.json at the top.
export function pairPages(beforeDir, afterDir) {
  const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
  const pagesIn = (dir) => {
    if (!fs.existsSync(dir)) return new Map();
    if (fs.existsSync(path.join(dir, 'report.json'))) return new Map([['page', dir]]);
    return new Map(fs.readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('.') && fs.existsSync(path.join(dir, d.name, 'report.json')))
      .map((d) => [d.name, path.join(dir, d.name)]));
  };
  const A = pagesIn(beforeDir);
  const B = pagesIn(afterDir);
  return [...A.keys()].filter((k) => B.has(k)).map((page) => ({
    page, beforeDir: A.get(page), afterDir: B.get(page),
    before: read(path.join(A.get(page), 'report.json')), after: read(path.join(B.get(page), 'report.json')),
    shots: fs.readdirSync(B.get(page)).filter((f) => f.endsWith('.png') && fs.existsSync(path.join(A.get(page), f))).sort(),
    onlyAfter: fs.readdirSync(B.get(page)).filter((f) => f.endsWith('.png') && !fs.existsSync(path.join(A.get(page), f))).sort(),
    onlyBefore: fs.readdirSync(A.get(page)).filter((f) => f.endsWith('.png') && !fs.existsSync(path.join(B.get(page), f))).sort(),
  }));
}

export function markdown(pages, { threshold, images }) {
  const out = ['# Before and after', ''];
  const tally = { better: 0, worse: 0 };
  for (const p of pages) for (const r of p.rows) if (tally[r.verdict] !== undefined) tally[r.verdict]++;
  out.push(`${pages.length} page${pages.length === 1 ? '' : 's'} compared: ${tally.better} measurement${tally.better === 1 ? '' : 's'} better, ${tally.worse} worse.` +
    (images ? ` Screenshots that changed by more than ${threshold}% of their pixels are shown before | after | changed pixels.` : ' Screenshots were not compared.'), '');
  if (pages.some((p) => p.rows.some((r) => r.verdict === 'not measured now' || r.verdict === 'measured now'))) {
    out.push('"Not measured now" and "measured now" mean one of the runs didn\'t take that measurement on that page, ' +
      'not that the site changed: a crawl runs keyboard, hover and --nav on the home page only (--full runs them everywhere), ' +
      'and older runs lack newer measurements.', '');
  }
  for (const p of pages) {
    out.push(`## ${p.page}`, '');
    if (p.rows.length) {
      out.push('| Measurement | Before | After | |', '|---|---|---|---|');
      for (const r of p.rows) out.push(`| ${r.field} | ${r.before ?? 'n/a'} | ${r.after ?? 'n/a'} | ${r.verdict} |`);
    } else out.push('No measurement moved.');
    if (images) {
      const changed = p.images.filter((i) => i.changed > threshold);
      out.push('');
      if (changed.length) for (const i of changed) out.push(`- ${i.shot}: ${i.changed.toFixed(1)}% changed${i.sizeChanged ? ' (the page height changed, so this compares the overlapping part)' : ''} → \`${i.file}\``);
      else out.push(`No screenshot changed by more than ${threshold}%.`);
      if (p.strips.length) out.push(`- Motion strips to compare by eye: ${p.strips.join(', ')}`);
    }
    if (p.onlyAfter?.length) out.push(`- New in this run (nothing to compare with): ${p.onlyAfter.join(', ')}`);
    if (p.onlyBefore?.length) out.push(`- Only in the earlier run: ${p.onlyBefore.join(', ')}`);
    out.push('');
  }
  return out.join('\n');
}

// Decodes both PNGs on a blank page and draws before | after | changed pixels (red over a faded after).
async function compose(page, a, b, maxW = 720) {
  return page.evaluate(async ([a, b, maxW]) => {
    const load = async (s) => { const img = new Image(); img.src = `data:image/png;base64,${s}`; await img.decode(); return img; };
    const [A, B] = await Promise.all([load(a), load(b)]);
    const w = Math.min(A.width, B.width);
    const h = Math.min(A.height, B.height);
    const px = (img) => { const c = new OffscreenCanvas(w, h); const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, w, h); };
    const da = px(A).data;
    const ib = px(B);
    const db = ib.data;
    const mask = new ImageData(w, h);
    let n = 0;
    for (let i = 0; i < da.length; i += 4) {
      const hit = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 40;
      if (hit) n++;
      const g = (db[i] + db[i + 1] + db[i + 2]) / 3;
      mask.data[i] = hit ? 230 : 255 - (255 - g) * 0.25;
      mask.data[i + 1] = hit ? 30 : 255 - (255 - g) * 0.25;
      mask.data[i + 2] = hit ? 30 : 255 - (255 - g) * 0.25;
      mask.data[i + 3] = 255;
    }
    const changed = (100 * n) / (w * h);
    const scale = Math.min(1, maxW / w);
    const cw = Math.round(w * scale);
    const ch = Math.round(h * scale);
    const gap = 12;
    const c = new OffscreenCanvas(cw * 3 + gap * 4, ch + 40 + gap);
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    const m = new OffscreenCanvas(w, h); m.getContext('2d').putImageData(mask, 0, 0);
    [[A, 'before'], [B, 'after'], [m, `changed ${changed.toFixed(1)}%`]].forEach(([img, label], i) => {
      const left = gap + i * (cw + gap);
      x.drawImage(img, 0, 0, w, h, left, 32, cw, ch);
      x.strokeStyle = '#999'; x.lineWidth = 1; x.strokeRect(left - 0.5, 31.5, cw + 1, ch + 1);
      x.fillStyle = '#111'; x.font = '600 18px system-ui, sans-serif'; x.fillText(label, left, 22);
    });
    const blob = await c.convertToBlob({ type: 'image/png' });
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return { changed, sizeChanged: A.width !== B.width || A.height !== B.height, png: btoa(bin) };
  }, [a.toString('base64'), b.toString('base64'), maxW]);
}

async function cli() {
  const args = process.argv.slice(2);
  const valued = ['--out', '--threshold'];
  const opt = (k) => { const i = args.indexOf(k); return i > -1 ? args[i + 1] : undefined; };
  const pos = args.filter((a, i) => !a.startsWith('--') && !valued.includes(args[i - 1]));
  if (!pos.length) { console.error('usage: node diff.mjs <shots dir> | <before dir> <after dir> [--out dir] [--threshold 0.5] [--no-images] [--json]'); process.exit(1); }
  const afterDir = path.resolve(pos[1] || pos[0]);
  const beforeDir = path.resolve(pos[1] ? pos[0] : path.join(pos[0], '.before'));
  const outDir = path.resolve(opt('--out') || path.join(afterDir, '.diff'));
  const threshold = Number(opt('--threshold') ?? 0.5);
  if (!Number.isFinite(threshold) || threshold < 0) { console.error('--threshold is a percentage, 0 or more'); process.exit(1); }
  if (!fs.existsSync(beforeDir)) { console.error(`No earlier evidence at ${beforeDir}. Re-shoot with shoot.mjs --pages, or pass two folders.`); process.exit(1); }

  const pages = pairPages(beforeDir, afterDir);
  if (!pages.length) { console.error(`No page is in both ${beforeDir} and ${afterDir}.`); process.exit(1); }
  for (const p of pages) { p.rows = compareReports(p.before, p.after); p.images = []; p.strips = p.shots.filter((s) => STRIPS.test(s)); }

  let images = !args.includes('--no-images');
  if (images) {
    let launch;
    try { ({ launch } = await import('./browser.mjs')); } catch { images = false; }
    if (images) {
      // browser.mjs exits when Playwright is missing; check first so the numbers still come out.
      const { createRequire } = await import('node:module');
      const req = createRequire(path.join(process.cwd(), 'noop.js'));
      const has = ['playwright', 'playwright-core'].some((n) => { try { req.resolve(n); return true; } catch { return false; } });
      if (!has) { console.error('Playwright not found here: comparing the numbers only.'); images = false; }
    }
    if (images) {
      const browser = await launch();
      const page = await (await browser.newContext()).newPage();
      for (const p of pages) {
        for (const shot of p.shots.filter((s) => !STRIPS.test(s))) {
          const a = fs.readFileSync(path.join(p.beforeDir, shot));
          const b = fs.readFileSync(path.join(p.afterDir, shot));
          if (a.equals(b)) { p.images.push({ shot, changed: 0 }); continue; }
          const r = await compose(page, a, b);
          const entry = { shot, changed: Math.round(r.changed * 10) / 10, sizeChanged: r.sizeChanged };
          if (r.changed > threshold) {
            const file = path.join(outDir, p.page, shot);
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, Buffer.from(r.png, 'base64'));
            entry.file = path.relative(outDir, file);
          }
          p.images.push(entry);
        }
      }
      await browser.close();
    }
  }
  const md = markdown(pages, { threshold, images });
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'diff.md'), md + '\n');
  if (args.includes('--json')) console.log(JSON.stringify(pages.map(({ page, rows, images: im, strips }) => ({ page, rows, images: im, strips })), null, 2));
  else console.log(md);
  console.error(`\nWrote ${path.join(outDir, 'diff.md')}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await cli();
