#!/usr/bin/env node
// Adapted from juliobsz/skills jury/scripts/shoot.mjs (MIT, see NOTICE).
// Visual QA: screenshots a running site the way a visitor experiences it (any framework).
//   node shoot.mjs <url> [--out .shots] [--steps n] [--nav] [--crawl] [--max 8] [--tabs 12] [--hovers 8] [--no-throttle]
//                  [--quick] [--full] [--parallel 3] [--phase desktop|phone]
// Per page: desktop frames (the first screen once it is still, then scroll steps), mobile frames
// on a throttled mid-range phone (4x CPU, slow 4G) with up to three taps timed for INP, a 360 px
// phone and a landscape phone, reduced-motion frames, keyboard-focus frames,
// rest/hover pairs per pointer target, page-transition frames (--nav clicks an internal link), plus
// report.json with console errors, failed requests, LCP/CLS, FPS, layout metrics, axe-core
// violations, the tab order, how each hover target reacts, whether anything moves at rest, and
// when the first screen stopped changing (an intro without a loading screen is waited out, up to a cap).
// The hover pass adds about 3 s per target; --hovers 0 skips the targets (idle check still runs).
// --crawl shoots one page of every type plus the 404 into <out>/<page>/ and writes summary.json.
// In a crawl the keyboard, hover and --nav passes run on the home page only (they mostly test
// site-wide parts); --full runs them on every page. Pages are shot --parallel at a time (3), and
// then each page's throttled phone pass runs alone, so its timings aren't skewed by the others.
// Scroll frames follow the page's height, one screen after another until a cap: 12 steps on desktop and 10
// on the phone for the home page (or a single page), 8 and 6 for the rest. --steps sets the number instead.
// report.json's desktop.seen and mobile.seen say how much of the page the frames show, and a frame where
// the page ignored the scroll is dropped.
// --quick crawls only the home page and the 404.
// A start URL with a path (https://site.com/docs/) crawls only what is linked under it; --whole-origin
// crawls the rest of the origin too.
// --pages home,work re-shoots only those pages of an earlier crawl in <out>, keeping the rest of
// summary.json. The old evidence for each moves to <out>/.before/<page>/ first, for diff.mjs.
// --phase desktop stops a crawl before the throttled phone passes; --phase phone runs only those, on
// the pages of that earlier crawl in <out>. A batch (calibrate.mjs shoot --sites n) uses the two to
// shoot several sites side by side and still time every phone with nothing else running.
// Motion (home page of a crawl, or the one page): frame strips of the intro from navigation, a
// wheel scroll and, with --nav, the page transition, each one PNG of timed frames the critic can
// read, plus how much of the screen changed between frames. --no-motion skips it.
// A loading screen is waited out for up to 45 s on desktop and 90 s on the phone. A start screen is
// passed the way a visitor passes it, by pressing its one control ("Enter", "Start", "Skip intro",
// "Hold to explore", "Click anywhere"; the quiet choice when it offers sound on or off): the screen is
// kept as d-00-start and report.json lists what was pressed under desktop.starts. Forms, consent, age
// and sign-in screens and bot checks are never touched. --no-start leaves start screens alone.
// On macOS WebGL is drawn on the graphics card (Metal); --software uses the software renderer everywhere.
// Read every PNG it writes.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { launch, ownContexts } from './browser.mjs';
import { pickPages } from './crawl.mjs';
import { shootPage } from './shoot-page.mjs';

const args = process.argv.slice(2);
const valued = ['--out', '--steps', '--max', '--tabs', '--hovers', '--parallel', '--pages', '--phase'];
const url = args.find((a, i) => !a.startsWith('--') && !valued.includes(args[i - 1]));
if (!url) { console.error('usage: node shoot.mjs <url> [--out dir] [--steps n] [--nav] [--crawl] [--max n] [--tabs n] [--hovers n] [--no-throttle] [--quick] [--full] [--parallel n] [--pages a,b] [--no-start] [--software] [--whole-origin]'); process.exit(1); }
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i > -1 ? args[i + 1] : d; };
const outRoot = path.resolve(opt('out', '.shots'));
const settings = {
  steps: parseInt(opt('steps', ''), 10) || null, // null: by the page's height
  tabs: parseInt(opt('tabs', '12'), 10),
  hovers: parseInt(opt('hovers', '8'), 10),
  nav: args.includes('--nav'),
  throttle: !args.includes('--no-throttle'),
  motion: !args.includes('--no-motion'),
  start: !args.includes('--no-start'), // press a start screen's one control, as a visitor would
};
const quick = args.includes('--quick');
const only = opt('pages') ? opt('pages').split(',').map((p) => p.trim()).filter(Boolean) : null;
const phase = opt('phase', null);
if (phase !== null && !['desktop', 'phone'].includes(phase)) { console.error('--phase takes desktop or phone'); process.exit(1); }
const crawl = args.includes('--crawl') || quick || !!only || !!phase;
const full = args.includes('--full');
const parallel = Math.max(1, Math.min(6, parseInt(opt('parallel', '3'), 10) || 1));

// axe-core from the project, else a pinned CDN copy checked against its hash (the same file as in
// the npm tarball), so runs are reproducible and a changed file is never run; without either the
// a11y pass is skipped. To bump: new version, and the sha384 of its axe.min.js.
const AXE_CDN = { url: 'https://cdn.jsdelivr.net/npm/axe-core@4.14.0/axe.min.js', sha384: 'lFUXB8tI4BaTE1bqxH9eeAXON2NH1qsdAhs7S5L++nUNP5QOy+hwr0C3TYEJUEl0' };
async function loadAxe() {
  try { return fs.readFileSync(createRequire(path.join(process.cwd(), 'noop.js')).resolve('axe-core/axe.min.js'), 'utf8'); } catch {}
  try {
    const r = await fetch(AXE_CDN.url, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) return null;
    const body = Buffer.from(await r.arrayBuffer());
    if (crypto.createHash('sha384').update(body).digest('base64') === AXE_CDN.sha384) return body.toString('utf8');
    console.error(`axe-core from ${AXE_CDN.url} does not match its pinned hash; skipping the a11y pass`);
  } catch {}
  return null;
}

// The links a page shows once its scripts have run, for sites whose menu is not in the HTML.
const renderedLinks = async (browser, u) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForSelector('a[href]', { state: 'attached', timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(500);
    return await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.href));
  } finally { await page.close(); }
};

// The numbers to act on, one line per page.
const brief = (name, r) => ({
  page: name,
  url: r.url,
  errors: r.errors.length + r.failed.length,
  overflow: !!(r.desktop.overflowX || r.mobile.overflowX),
  overflowSmall: r.small?.overflowX ?? null,
  overflowLandscape: r.landscape?.overflowX ?? null,
  h1HiddenLandscape: r.landscape ? r.landscape.h1Visible === false : null,
  mobileInpMs: r.mobile.vitals?.inpMs ?? null,
  mobileLoaderMs: r.mobile.loaderMs ?? null,
  smallTargets: r.mobile.smallTargets?.length || 0,
  hiddenTextReduced: r.reduced?.hiddenText ?? null,
  movingReduced: r.reduced?.moving ?? null,
  heroSettledMs: r.desktop.settledMs ?? null,
  mobileLcpMs: r.mobile.vitals?.lcpMs ?? null,
  mobileCls: r.mobile.vitals?.cls ?? null,
  desktopFps: r.desktop.scrollFps?.fps ?? null,
  mobileFps: r.mobile.scrollFps?.fps ?? null,
  axeSerious: r.a11y?.serious ?? null,
  axeViolations: r.a11y?.violations?.map((v) => `${v.id} x${v.count}`) ?? r.a11y?.skipped,
  skipLinkFirst: r.keyboard?.skipLinkFirst ?? null,
  noVisibleFocus: r.keyboard?.noVisibleFocus?.length ?? null,
  invisibleFocus: r.keyboard?.invisibleFocus?.length ?? null,
  noHoverChange: r.hover?.noHoverChange?.length ?? null,
  colorOnly: r.hover?.colorOnly?.length ?? null,
  idleMotion: r.desktop.idleMotion ?? null,
  seen: r.desktop.seen?.share ?? null,
  mobileSeen: r.mobile.seen?.share ?? null,
});

const browser = await launch({ gpu: !args.includes('--software') });
const axeSource = await loadAxe();
if (crawl) {
  // With --pages, reuse the earlier crawl's page list so names and URLs match, and keep its entries.
  const summaryPath = path.join(outRoot, 'summary.json');
  let earlier = null;
  if (phase === 'phone' && !fs.existsSync(summaryPath)) { console.error(`--phase phone needs the crawl from --phase desktop in ${outRoot}`); process.exit(1); }
  if ((only || phase === 'phone') && fs.existsSync(summaryPath)) {
    try { earlier = JSON.parse(fs.readFileSync(summaryPath, 'utf8')); } catch { earlier = null; }
    if (!Array.isArray(earlier)) earlier = null;
  }
  const all = earlier
    ? earlier.filter((e) => e && typeof e.page === 'string' && typeof e.url === 'string').map((e) => ({ name: e.page.replace(/[^a-z0-9-]/gi, '_'), url: e.url }))
    : await pickPages(url, quick ? 1 : parseInt(opt('max', '8'), 10), { wholeOrigin: args.includes('--whole-origin'), render: (u) => renderedLinks(browser, u) });
  const targets = only ? all.filter((t) => only.includes(t.name)) : all;
  if (only) {
    const missing = only.filter((n) => !all.some((t) => t.name === n));
    if (missing.length) console.error(`not in the crawl: ${missing.join(', ')} (pages: ${all.map((t) => t.name).join(', ')})`);
    if (!targets.length) { await browser.close(); process.exit(1); }
    // Keep the last evidence of each page for diff.mjs. Page names only hold [a-z0-9_-], so .before can't clash.
    for (const t of targets) {
      const dir = path.join(outRoot, t.name);
      if (!fs.existsSync(dir)) continue;
      const keep = path.join(outRoot, '.before', t.name);
      fs.rmSync(keep, { recursive: true, force: true });
      fs.mkdirSync(path.dirname(keep), { recursive: true });
      fs.renameSync(dir, keep);
    }
  }
  const reports = new Map();
  const failed = new Map();
  // The phone phase picks up each page's report where the desktop phase left it.
  if (phase === 'phone') for (const t of targets) {
    try {
      const r = JSON.parse(fs.readFileSync(path.join(outRoot, t.name, 'report.json'), 'utf8'));
      if (r && typeof r === 'object' && Array.isArray(r.errors) && Array.isArray(r.failed) && Array.isArray(r.files) && Array.isArray(r.notes) && r.desktop && r.mobile) reports.set(t.name, r);
    } catch {}
  }
  // One page the browser can't get through must not cost the rest of the crawl. A failure closes
  // only that page's own contexts (shootPage closes each it opens; a throw leaves its open), so
  // pages running beside it carry on. Comparing the browser's contexts before and after would also
  // close the ones a page beside it opened meanwhile.
  const attempt = async (t, opts) => {
    const own = ownContexts(browser);
    try {
      reports.set(t.name, await shootPage(own, axeSource, t.url, path.join(outRoot, t.name), settings, { ...opts, report: reports.get(t.name) }));
      failed.delete(t.name);
    } catch (e) {
      const why = e.message.split('\n')[0];
      console.error(`  ${t.name} failed: ${why}`);
      failed.set(t.name, why);
      await own.closeAll();
    }
  };
  // Every pass but the throttled phone, a few pages at a time.
  const queue = phase === 'phone' ? [] : [...targets];
  await Promise.all(Array.from({ length: Math.min(parallel, queue.length) }, async () => {
    for (let t; (t = queue.shift());) {
      console.error(`shooting ${t.name}: ${t.url}`);
      await attempt(t, { mobile: false, extras: full || t.name === 'home' });
    }
  }));
  // A page that failed gets one more try with nothing beside it: a slow answer often comes the second time.
  for (const t of phase === 'phone' ? [] : targets.filter((x) => failed.has(x.name))) {
    console.error(`once more ${t.name}: ${t.url}`);
    await attempt(t, { mobile: false, extras: full || t.name === 'home' });
  }
  // Then the throttled phone, one page at a time with nothing else running.
  for (const t of phase === 'desktop' ? [] : targets) {
    if (!reports.has(t.name)) continue;
    console.error(`phone ${t.name}`);
    await attempt(t, { desktop: false, extras: full || t.name === 'home' });
  }
  // A page whose phone pass failed keeps the rest of its evidence.
  const shot = new Map(targets.filter((t) => phase !== 'phone' || reports.has(t.name)).map((t) => [t.name, reports.has(t.name)
    ? { ...brief(t.name, reports.get(t.name)), ...(failed.has(t.name) ? { phoneFailed: failed.get(t.name) } : {}) }
    : { page: t.name, url: t.url, shootFailed: failed.get(t.name) }]));
  const summary = earlier ? earlier.map((e) => shot.get(e?.page) || e) : [...shot.values()];
  for (const [name, entry] of shot) if (!summary.includes(entry)) summary.push(entry);
  fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  console.log(`\n${targets.length} pages shot into ${outRoot}/<page>/ (report.json in each). Read every PNG.`);
  if (only) console.log(`The earlier evidence is in ${path.join(outRoot, '.before')}/: node diff.mjs ${outRoot} compares them.`);
} else {
  const report = await shootPage(browser, axeSource, url, outRoot, settings);
  console.log(JSON.stringify({ ...report, files: `${report.files.length} screenshots in ${outRoot}` }, null, 2));
}
await browser.close();
