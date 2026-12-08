#!/usr/bin/env node
// A critic pack: the evidence from shoot.mjs laid out on contact sheets, so a critic opens about
// a fifth as many images and still sees every frame, labeled with its file name.
//   node pack.mjs <shots dir> [--out <dir>] [--audit audit.txt] [--max 1568] [--plan]
// Per page: desktop scroll frames two across, phone frames five across, the 360 px, landscape and
// reduced-motion frames on one sheet, keyboard frames, and hover pairs side by side. The home hero and
// the motion strips are copied at full size. Each page's report.json, summary.json and, with --audit,
// the audit and the scripted developer scores (dev.mjs) go in too, and index.md lists which frames
// are on which sheet. Default --out is <shots>/../pack. --plan prints the layout and writes nothing.
// The originals are never changed: when a detail on a sheet matters, open that frame in the shots folder.
// Needs Playwright to draw the sheets (it says so and stops without it); the layout is zero-dependency.
// Page names and files come from shoot.mjs and are untrusted: names that could leave the folder are skipped.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pngSize } from './verify.mjs';

export const LABEL_H = 22;
const GAP = 8;
// Which sheet a frame goes on and how wide it is drawn there (px, never wider than the frame).
// null: copied at full size instead.
export function place(name, isHome) {
  if (/^d-(80|81|90)-/.test(name)) return null;
  if (name === 'd-01-hero' && isHome) return null;
  if (/^d-/.test(name)) return { sheet: 'desktop', width: 776 };
  if (/^m-/.test(name)) return { sheet: 'phone', width: 292 };
  if (/^s-/.test(name)) return { sheet: 'sizes', width: 288 };
  if (/^l-/.test(name)) return { sheet: 'sizes', width: 480 };
  if (/^r-/.test(name)) return { sheet: 'sizes', width: 776 };
  if (/^k-/.test(name)) return { sheet: 'focus', width: 776 };
  if (/^h-/.test(name)) return { sheet: 'hover', width: 384 };
  return { sheet: 'other', width: 776 };
}

// Shelf layout: tiles left to right, a new row when the width is used, a new sheet when the height is.
// items: [{ name, w, h, width }] in reading order. Returns [{ width, height, tiles: [{ name, x, y, w, h }] }].
export function layout(items, max = 1568) {
  const sheets = [];
  let cur = null; let x = 0; let y = 0; let rowH = 0;
  const open = () => { cur = { width: 0, height: 0, tiles: [] }; sheets.push(cur); x = 0; y = 0; rowH = 0; };
  for (const it of items) {
    let w = Math.min(it.width, it.w, max);
    let h = Math.round(it.h * (w / it.w));
    // A tile taller than a sheet (a full-page frame) is shrunk to fit one.
    if (h + LABEL_H > max) { h = max - LABEL_H; w = Math.max(1, Math.round(it.w * (h / it.h))); }
    if (!cur) open();
    if (x && x + w > max) { x = 0; y += rowH + GAP; rowH = 0; }
    if (y && y + h + LABEL_H > max) open();
    cur.tiles.push({ name: it.name, x, y, w, h });
    cur.width = Math.max(cur.width, x + w);
    cur.height = Math.max(cur.height, y + h + LABEL_H);
    rowH = Math.max(rowH, h + LABEL_H);
    x += w + GAP;
  }
  return sheets;
}

const safe = (n) => typeof n === 'string' && n === path.basename(n) && !n.startsWith('.');

// Reads a shots folder into a plan: per page, the sheets to draw and the files to copy.
export function plan(shots, max = 1568) {
  let pages;
  try {
    const summary = JSON.parse(fs.readFileSync(path.join(shots, 'summary.json'), 'utf8'));
    pages = summary.filter((p) => p && safe(p.page) && fs.existsSync(path.join(shots, p.page))).map((p) => ({ page: p.page, dir: path.join(shots, p.page) }));
  } catch {
    if (!fs.existsSync(path.join(shots, 'report.json'))) throw new Error(`no summary.json or report.json in ${shots}`);
    pages = [{ page: 'home', dir: shots, flat: true }];
  }
  const out = [];
  let frames = 0;
  for (const p of pages) {
    const names = fs.readdirSync(p.dir).filter((f) => f.endsWith('.png') && safe(f)).sort();
    const groups = new Map(); const copies = [];
    for (const f of names) {
      const name = f.slice(0, -4);
      const size = pngSize(readHead(path.join(p.dir, f)));
      if (!size || !size.width || !size.height) continue;
      frames++;
      const where = place(name, p.page === 'home');
      if (!where) { copies.push(f); continue; }
      if (!groups.has(where.sheet)) groups.set(where.sheet, []);
      groups.get(where.sheet).push({ name, w: size.width, h: size.height, width: where.width });
    }
    const sheets = [];
    for (const [group, items] of groups) layout(items, max).forEach((s, i, all) => sheets.push({ file: `${group}${all.length > 1 ? `-${i + 1}` : ''}.jpg`, ...s }));
    out.push({ page: p.page, dir: p.dir, flat: !!p.flat, sheets, copies });
  }
  return { pages: out, frames, images: out.reduce((a, p) => a + p.sheets.length + p.copies.length, 0) };
}
function readHead(file) { const fd = fs.openSync(file, 'r'); const b = Buffer.alloc(32); fs.readSync(fd, b, 0, 32, 0); fs.closeSync(fd); return b; }

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function sheetHtml(sheet, dir) {
  const tiles = sheet.tiles.map((t) => `<div class="l" style="left:${t.x}px;top:${t.y}px;width:${t.w}px">${esc(t.name)}</div>` +
    `<img src="${esc(pathToFileURL(path.join(dir, `${t.name}.png`)).href)}" style="left:${t.x}px;top:${t.y + LABEL_H}px;width:${t.w}px;height:${t.h}px">`).join('\n');
  return `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#1b1b1b}#s{position:relative;width:${sheet.width}px;height:${sheet.height}px}` +
    `img,.l{position:absolute;display:block}.l{height:${LABEL_H}px;font:13px/${LABEL_H}px ui-monospace,Menlo,monospace;color:#fff;background:#000;white-space:nowrap;overflow:hidden;text-indent:6px}</style><div id="s">${tiles}</div>`;
}

export function indexMd(p, { audit = false } = {}) {
  const lines = ['# Critic pack', '',
    `${p.frames} frames on ${p.images} images. Every tile is labeled with its file name; the full-size frame of that name is in the shots folder.`, '',
    'Prefixes: d- desktop 1440, m- phone 390, s- phone 360, l- phone in landscape, r- reduced motion, k- keyboard focus, h-NN-rest / h-NN-hover one pointer target at rest and under the pointer. ' +
    'd-80-motion-intro, d-81-motion-scroll and d-90-transition are strips of timed frames, kept at full size.', '',
    `Measurements: summary.json, each page's report.json${audit ? ', audit.txt and dev.md (the developer areas already scored by script)' : ''}.`, ''];
  for (const pg of p.pages) {
    lines.push(`## ${pg.page}`, '');
    for (const s of pg.sheets) lines.push(`- \`${pg.page}/${s.file}\`: ${s.tiles.map((t) => t.name).join(', ')}`);
    for (const c of pg.copies) lines.push(`- \`${pg.page}/${c}\` (full size)`);
    lines.push('');
  }
  return lines.join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  const valued = ['--out', '--audit', '--max'];
  const opt = (k, d) => { const i = args.indexOf(k); return i > -1 && args[i + 1] ? args[i + 1] : d; };
  const src = args.find((a, i) => !a.startsWith('--') && !valued.includes(args[i - 1]));
  if (!src) { console.error('usage: node pack.mjs <shots dir> [--out dir] [--audit audit.txt] [--max 1568] [--plan]'); process.exit(1); }
  const shots = path.resolve(src);
  const out = path.resolve(opt('--out', path.join(shots, '..', 'pack')));
  const max = Math.max(600, Math.min(4000, parseInt(opt('--max', '1568'), 10) || 1568));
  const auditPath = opt('--audit');
  let p;
  try { p = plan(shots, max); } catch (e) { console.error(e.message); process.exit(1); }
  if (args.includes('--plan')) { console.log(indexMd(p, { audit: !!auditPath })); return; }
  if (out === shots || shots.startsWith(out + path.sep)) { console.error('--out must not be the shots folder or a folder that holds it'); process.exit(1); }

  // Only ever clear a folder this script made: an earlier pack, or nothing at all.
  if (fs.existsSync(out)) {
    const made = fs.existsSync(path.join(out, 'index.md')) && fs.readFileSync(path.join(out, 'index.md'), 'utf8').startsWith('# Critic pack');
    if (!made && fs.readdirSync(out).length) { console.error(`${out} holds other files; give --out an empty folder or an earlier pack`); process.exit(1); }
    if (made) fs.rmSync(out, { recursive: true, force: true });
  }
  fs.mkdirSync(out, { recursive: true });
  const { launch } = await import('./browser.mjs');
  const browser = await launch();
  const page = await (await browser.newContext({ viewport: { width: max, height: max }, deviceScaleFactor: 1 })).newPage();
  const tmp = path.join(out, '.sheet.html');
  for (const pg of p.pages) {
    const dest = path.join(out, pg.page);
    fs.mkdirSync(dest, { recursive: true });
    for (const s of pg.sheets) {
      fs.writeFileSync(tmp, sheetHtml(s, pg.dir));
      await page.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
      await page.locator('#s').screenshot({ path: path.join(dest, s.file), type: 'jpeg', quality: 88 });
    }
    for (const c of pg.copies) fs.copyFileSync(path.join(pg.dir, c), path.join(dest, c));
    if (fs.existsSync(path.join(pg.dir, 'report.json'))) fs.copyFileSync(path.join(pg.dir, 'report.json'), path.join(dest, 'report.json'));
  }
  fs.rmSync(tmp, { force: true });
  await browser.close();
  if (fs.existsSync(path.join(shots, 'summary.json'))) fs.copyFileSync(path.join(shots, 'summary.json'), path.join(out, 'summary.json'));
  if (auditPath) {
    const audit = fs.readFileSync(path.resolve(auditPath), 'utf8');
    fs.writeFileSync(path.join(out, 'audit.txt'), audit);
    const { devScores, devMarkdown } = await import('./dev.mjs');
    const { loadShots } = await import('./score.mjs');
    const dev = devScores(loadShots(shots), audit);
    fs.writeFileSync(path.join(out, 'dev.md'), devMarkdown(dev));
    fs.writeFileSync(path.join(out, 'dev.json'), JSON.stringify(dev, null, 2) + '\n');
  }
  fs.writeFileSync(path.join(out, 'index.md'), indexMd(p, { audit: !!auditPath }));
  const bytes = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((a, e) => a + (e.isDirectory() ? bytes(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
  console.log(`${p.frames} frames packed onto ${p.images} images in ${out} (${(bytes(out) / 1048576).toFixed(1)} MB). index.md lists them.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
