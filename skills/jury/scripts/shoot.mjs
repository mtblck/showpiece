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
import { launch } from './browser.mjs';
import { pickPages } from './crawl.mjs';
import { loaderScan } from './loader.mjs';
import { gateScan, gatePending, wallScan } from './gate.mjs';

const args = process.argv.slice(2);
const valued = ['--out', '--steps', '--max', '--tabs', '--hovers', '--parallel', '--pages', '--phase'];
const url = args.find((a, i) => !a.startsWith('--') && !valued.includes(args[i - 1]));
if (!url) { console.error('usage: node shoot.mjs <url> [--out dir] [--steps n] [--nav] [--crawl] [--max n] [--tabs n] [--hovers n] [--no-throttle] [--quick] [--full] [--parallel n] [--pages a,b] [--no-start] [--software] [--whole-origin]'); process.exit(1); }
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i > -1 ? args[i + 1] : d; };
const outRoot = path.resolve(opt('out', '.shots'));
const fixedSteps = parseInt(opt('steps', ''), 10) || null;
const tabs = parseInt(opt('tabs', '12'), 10);
const hovers = parseInt(opt('hovers', '8'), 10);
const nav = args.includes('--nav');
const quick = args.includes('--quick');
const only = opt('pages') ? opt('pages').split(',').map((p) => p.trim()).filter(Boolean) : null;
const phase = opt('phase', null);
if (phase !== null && !['desktop', 'phone'].includes(phase)) { console.error('--phase takes desktop or phone'); process.exit(1); }
const crawl = args.includes('--crawl') || quick || !!only || !!phase;
const full = args.includes('--full');
const parallel = Math.max(1, Math.min(6, parseInt(opt('parallel', '3'), 10) || 1));
const throttle = !args.includes('--no-throttle');
const motionOn = !args.includes('--no-motion');
const startOn = !args.includes('--no-start'); // press a start screen's one control, as a visitor would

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

// What the tracked loader shows now (its text and opacity), so a readout that still moves can be told
// from one that is stuck.
const loaderState = `(() => { const l = (${loaderScan})(false); if (!l) return null; const e = document.querySelector('[data-shoot-loader]') || document.getElementById('loader'); return e ? (e.innerText || '').trim().slice(0, 60) + '|' + getComputedStyle(e).opacity : l.el; })()`;

// Gets a freshly opened page to what a visitor scores: the loading screen over, and any start screen
// ("Enter", "Skip intro", "Hold to explore", "Click anywhere") passed the way a visitor passes it, by
// pressing its one control. It never fills or submits anything: gate.mjs leaves forms, consent, age
// and sign-in alone. A loader gets `base` ms, and up to `max` ms while it is still on screen and the
// first pass saw it end (memo.loaderEnded !== false). At most three start controls in a row are pressed.
// Returns { loaderOver, loaderGoneAt, starts }: loaderGoneAt is when a look first found the loader gone;
// starts lists { text, el, how, hold, urlChanged, passed }.
// memo carries what the first pass of a page learned to its later passes: { loaderEnded, gated }.
async function ready(page, base, max, memo, onStart = null) {
  const t0 = Date.now();
  const limit = () => (memo.loaderEnded === false ? base : max);
  const look = startOn && memo.gated !== false;
  const starts = [];
  let loaderOver = true;
  let seen = null; let sawLoader = false; let loaderGoneAt = null;
  let since = t0; // when the page last changed state: opened, loader gone, or a start control pressed
  const patience = memo.patience || 20000;
  for (;;) {
    const loader = await page.evaluate(loaderState).catch(() => null);
    if (loader !== null) { sawLoader = true; loaderGoneAt = null; since = Date.now(); } else loaderGoneAt ??= Date.now();
    const gate = look && starts.length < 3 ? await page.evaluate(`(${gateScan})()`).catch(() => null) : null;
    // Press a start control once it has been there for two looks in a row, so one that is still
    // fading in, or flashes past during loading, is not pressed early.
    if (gate && seen && seen.el === gate.el && seen.text === gate.text) {
      if (onStart) await onStart(gate, starts.length);
      const before = page.url();
      await page.mouse.move(gate.x, gate.y);
      await page.mouse.down();
      if (gate.hold) {
        const end = Date.now() + 6000;
        while (Date.now() < end) {
          await page.waitForTimeout(400);
          const g = await page.evaluate(`(${gateScan})()`).catch(() => null);
          if (!g || g.text !== gate.text) break;
        }
      }
      await page.mouse.up();
      await page.waitForTimeout(1500);
      await page.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => {});
      const still = await page.evaluate(`(${gateScan})()`).catch(() => null);
      starts.push({ text: gate.text, el: gate.el, how: gate.how, hold: !!gate.hold, urlChanged: page.url() !== before, passed: !still || still.el !== gate.el || still.text !== gate.text });
      if (!starts[starts.length - 1].passed) break;
      seen = null;
      since = Date.now();
      continue;
    }
    seen = gate;
    const waited = Date.now() - t0;
    if (loader === null && !gate) {
      // Nothing to press yet. A page that still looks like a start screen (an overlay over the whole
      // window, or a page that cannot scroll) gets up to `patience` ms since the loader went or the last
      // press for its control to show (20 s; 45 s on the slowed-down phone); others 1.5 s.
      const idle = Date.now() - since;
      const pending = look && idle < patience && (await page.evaluate(`(${gatePending})()`).catch(() => false));
      if (!pending && (idle >= 1500 || !look)) break;
    }
    if (loader !== null && waited >= limit()) { loaderOver = false; break; }
    if (loader === null && gate && waited >= max) break;
    await page.waitForTimeout(gate ? 600 : 300);
  }
  if (sawLoader && memo.loaderEnded == null) memo.loaderEnded = loaderOver;
  if (memo.gated == null) memo.gated = starts.length > 0;
  return { loaderOver, loaderGoneAt, starts };
}

// Runs before any page script: records LCP (and its element), load-time CLS, and the loader, if
// any: scanned at DOMContentLoaded and every 100 ms for the first 4 s, since one that removes
// itself early, or that a script adds after parsing, would otherwise go unseen.
const vitalsInit = (scan) => {
  window.__vitals = { lcpMs: null, lcpElement: null, cls: 0, inpMs: null, loader: null, loaderEndMs: null };
  // Once found it is followed until it goes, so its time is its own and not that of a later check.
  const follow = () => { if (scan(false)) setTimeout(follow, 100); else window.__vitals.loaderEndMs = Math.round(performance.now()); };
  const look = () => { window.__vitals.loader ||= scan(true); if (window.__vitals.loader) follow(); else if (performance.now() < 4000) setTimeout(look, 100); };
  document.addEventListener('DOMContentLoaded', look);
  const describe = (e) => !e ? null : e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : '');
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__vitals.lcpMs = Math.round(e.startTime); window.__vitals.lcpElement = describe(e.element) || e.url || null; } }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__vitals.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    // Slowest tap-to-next-paint among the taps the mobile pass makes: a lab stand-in for INP.
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.interactionId) window.__vitals.inpMs = Math.max(window.__vitals.inpMs || 0, Math.round(e.duration)); }).observe({ type: 'event', durationThreshold: 16, buffered: true });
  } catch {}
};
const vitalsScript = { content: `(${vitalsInit})(${loaderScan});` };
const vitals = (page) => page.evaluate(() => {
  const { loader, loaderEndMs, ...v } = window.__vitals;
  return { ...v, cls: Math.round(v.cls * 1000) / 1000 };
});
// The loader the init script saw, else one showing now; null if the page has none.
const findLoader = (page) => page.evaluate(`window.__vitals?.loader || (${loaderScan})(true)`);

// How long the loading screen held, from navigation: as the page timed it, else when a look first found
// it gone. One that never went counts up to now.
const loaderTime = async (page, got, t0) => {
  if (!got.loaderOver) return Date.now() - t0;
  return (await page.evaluate(() => window.__vitals?.loaderEndMs ?? null).catch(() => null)) ?? (got.loaderGoneAt ?? Date.now()) - t0;
};

// Opens a page the way a visitor meets it: as soon as the HTML is parsed, then up to `cap` ms
// for the load event. A heavy page on the throttled phone can take longer than any timeout to
// fire load, while visitors already see it. Returns ms from `t0` to load, or null if it never came.
async function open(page, url, t0, cap = 30000) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  return page.waitForLoadState('load', { timeout: cap }).then(() => Date.now() - t0, () => null);
}


// Fraction of pixels that differ between two PNG buffers, decoded on a blank `scratch` page (no
// CSP). `r` limits the comparison to a region of the images (x, y, width, height in image pixels).
const pxDiff = (scratch, a, b, r = null) => scratch.evaluate(async ([a, b, r]) => {
  const read = async (s) => {
    const img = new Image();
    img.src = `data:image/${s.startsWith('/9j/') ? 'jpeg' : 'png'};base64,${s}`;
    await img.decode();
    const c = new OffscreenCanvas(img.width, img.height);
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    const { x: rx, y: ry, width: rw, height: rh } = r || { x: 0, y: 0, width: img.width, height: img.height };
    return x.getImageData(rx, ry, Math.max(1, rw), Math.max(1, rh)).data;
  };
  const [A, B] = await Promise.all([read(a), read(b)]);
  if (A.length !== B.length) return 1;
  let n = 0;
  for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 40) n++;
  return n / (A.length / 4);
}, [a.toString('base64'), b.toString('base64'), r]);

// Waits at least `min` ms, then until the screen stops changing, for at most `max` ms more. Sites
// without a loading screen often run an intro that a fixed wait
// would shoot mid-animation. Small ambient motion (particles, a slow shader) counts as settled.
// Still means three checks in a row (about 1.2 s) within 1% of the frame that began the run:
// intros pause between steps, and a single still pair mistook a pause for the end.
// Returns `settledMs`, the ms from `t0` by which the screen was still (null if it never was), and
// `changing`, whether it was still changing once `min` had passed.
async function settle(page, t0, min, max) {
  await page.waitForTimeout(min);
  const scratch = await page.context().newPage();
  try {
    const end = Date.now() + max;
    // Small JPEGs: the same frame encodes the same, and they decode far faster than full PNGs.
    const grab = () => page.screenshot({ type: 'jpeg', quality: 50, scale: 'css' });
    let base = await grab();
    let since = Date.now();
    let still = 0;
    let changing = false;
    while (Date.now() < end) {
      await page.waitForTimeout(400);
      const next = await grab();
      if (await pxDiff(scratch, base, next) < 0.01) {
        if (++still >= 3) return { settledMs: since - t0, changing };
      } else {
        changing = true;
        still = 0;
        base = next;
        since = Date.now();
      }
    }
    return { settledMs: null, changing };
  } finally {
    await scratch.close();
  }
}
// Wheel-scroll like a person so smooth-scroll libraries see real input.
const wheelTo = async (page, y) => {
  for (let i = 0; i < 80; i++) {
    const cur = await page.evaluate(() => scrollY);
    const d = y - cur;
    if (Math.abs(d) < 8) break;
    await page.mouse.wheel(0, Math.max(-900, Math.min(900, d)));
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(1300); // let reveals finish
};
const metrics = (page) => page.evaluate(() => {
  const de = document.documentElement;
  const overflowX = de.scrollWidth > innerWidth + 1;
  const offenders = overflowX
    ? [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 5).map((e) => e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ').join('.') : ''))
    : [];
  const h1 = [...document.querySelectorAll('h1')].map((h) => h.innerText.trim().slice(0, 60));
  const small = [...document.querySelectorAll('a, button, [role="button"]')].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && (r.width < 24 || r.height < 24);
  }).slice(0, 8).map((e) => `${(e.innerText || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 24)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`);
  // GL planes render on a canvas UNDER the content: an opaque background on the element or any
  // ancestor inside <main> hides the plane completely (shows up as empty boxes).
  const glHidden = de.classList.contains('gl-on') ? [...document.querySelectorAll('[data-gl]')].map((el) => {
    for (let n = el; n && n.tagName !== 'MAIN' && n !== document.body; n = n.parentElement) {
      const cs = getComputedStyle(n);
      const a = cs.backgroundColor.match(/[\d.]+/g);
      const opaque = (a && (a.length < 4 ? true : +a[3] > 0.05) && cs.backgroundColor !== 'rgba(0, 0, 0, 0)') || cs.backgroundImage !== 'none';
      if (opaque) return `${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).split(' ')[0] : ''} covered by ${n === el ? 'itself' : n.tagName.toLowerCase() + (n.className ? '.' + String(n.className).split(' ')[0] : '')}`;
    }
    return null;
  }).filter(Boolean).slice(0, 6) : [];
  return { height: de.scrollHeight, overflowX, offenders, h1, smallTargets: small, glHidden, title: document.title, glOn: de.classList.contains('gl-on') };
});
// Frame rate over `ms`. With `scrollPx`, the page also scrolls that far each frame (touch-like).
const fps = (page, ms = 2000, scrollPx = 0) => page.evaluate(([ms, scrollPx]) => new Promise((res) => {
  let n = 0; const t0 = performance.now(); let worst = 0; let last = t0;
  const f = (t) => { n++; worst = Math.max(worst, t - last); last = t; if (scrollPx) scrollBy(0, scrollPx); if (t - t0 < ms) requestAnimationFrame(f); else res({ fps: Math.round((n * 1000) / (t - t0)), worstFrameMs: Math.round(worst) }); };
  requestAnimationFrame(f);
}), [ms, scrollPx]);

// axe-core, WCAG 2.1 A/AA. Contrast failures carry the measured colors and ratio;
// "needsReview" counts text axe could not judge (usually text over images or canvas).
async function a11y(page, axeSource) {
  if (!axeSource) return { skipped: 'axe-core not found: run npm i -D axe-core in the project' };
  await page.evaluate(axeSource);
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }, resultTypes: ['violations', 'incomplete'] });
    const violations = r.violations.map((v) => ({
      id: v.id, impact: v.impact, help: v.help, count: v.nodes.length,
      nodes: v.nodes.slice(0, 4).map((n) => {
        const d = n.any.find((c) => c.data && c.data.contrastRatio)?.data;
        return d ? `${n.target.join(' ')} (${d.fgColor} on ${d.bgColor}, ${d.contrastRatio}:1, needs ${d.expectedContrastRatio})` : n.target.join(' ');
      }),
    }));
    const needsReview = r.incomplete.find((v) => v.id === 'color-contrast')?.nodes.length || 0;
    return { violations, serious: violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').length, contrastNeedsReview: needsReview };
  });
}

// Tab through the page like a keyboard user. Flags focus stops with no visible change in style
// (heuristic: compares the element, its pseudo-elements and first children focused vs blurred)
// and focus landing on elements that are invisible or off screen.
async function keyboard(page, shot) {
  const stops = [];
  const noVisibleFocus = [];
  const invisibleFocus = [];
  let repeats = 0;
  for (let i = 1; i <= tabs; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(250);
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const style = (e, pseudo) => { const cs = getComputedStyle(e, pseudo); return [cs.outlineStyle, cs.outlineWidth, cs.outlineColor, cs.boxShadow, cs.backgroundColor, cs.color, cs.textDecorationLine, cs.borderColor, cs.opacity, cs.transform, cs.content].join('|'); };
      window.__snap = () => [style(el), style(el, '::before'), style(el, '::after'), ...[...el.children].slice(0, 3).map((c) => style(c))].join('#');
      window.__focused = el;
      let alpha = 1;
      for (let n = el; n; n = n.parentElement) alpha *= parseFloat(getComputedStyle(n).opacity);
      const r = el.getBoundingClientRect();
      return {
        tag: el.tagName.toLowerCase(),
        label: (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('href') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40),
        href: el.getAttribute('href'),
        visible: alpha > 0.1 && r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
        focused: window.__snap(),
      };
    });
    if (!stop) { stops.push('(body: focus left the page)'); break; }
    if (i <= 4) await shot(page, `k-${String(i).padStart(2, '0')}-focus`);
    const blurred = await page.evaluate(async () => { window.__focused.blur(); await new Promise((r) => setTimeout(r, 300)); const s = window.__snap(); window.__focused.focus({ preventScroll: true }); return s; });
    const name = `${stop.tag} "${stop.label}"`;
    if (stops.length && stops[stops.length - 1] === name) repeats++;
    stops.push(name);
    if (!stop.visible) invisibleFocus.push(name);
    else if (blurred === stop.focused) noVisibleFocus.push(name);
    if (repeats >= 2) break;
  }
  const first = stops[0] || '';
  return {
    stops,
    skipLinkFirst: /skip|#main|#content/i.test(first),
    noVisibleFocus,
    invisibleFocus,
    stuck: repeats >= 2,
  };
}

// Point at things like a mouse user. Picks varied targets (engine-marked ones first, then
// buttons, then links in content, nav and footer, one per class signature) and moves the pointer
// onto each, off-center (magnetic pull is zero at the exact center), after checking that the
// target is really what sits under the pointer. A target reacts if its computed style changes
// (element, pseudo-elements, descendants, cursor follower) or the pixels around it change by more
// than the page's own idle motion. Both are needed: a finished letter roll looks identical to
// rest but its transforms changed, while a shader hover changes pixels but not the target's style.
// The changed properties tell a color swap from movement: a primary target (a link or button
// that is not legal, cookie, social or small footer text) whose hover only changes color lands
// in `colorOnly`, a list to review by eye (a full fill or inversion is a real treatment, a
// text-color swap is not). When the area already moves at rest (a live shader) and no style
// changed, pixels can't tell a hover apart: the target is `masked`, judged from its pair. Each
// target is saved as a clipped pair, h-NN-rest.png and h-NN-hover.png, at the same coordinates.
// Also records whether anything moves while the pointer is still, at the top and further down.
const COLOR_PROPS = new Set(['color', 'backgroundColor', 'borderColor', 'textDecorationLine', 'textDecorationColor']);
async function hover(page, save) {
  const scratch = await page.context().newPage();
  const diff = (a, b, r) => pxDiff(scratch, a, b, r);

  // Idle: pointer parked mid-left edge (the corners hold UI), cursor follower masked, after
  // intros and the follower have settled. Sampled at the top, then lower down if nothing moved.
  const mask = [page.locator('#cursor')];
  const still = async () => {
    await page.mouse.move(2, 450);
    await page.waitForTimeout(1500);
    const a = await page.screenshot({ mask });
    await page.waitForTimeout(1500);
    return (await diff(a, await page.screenshot({ mask }))) > 0.0005;
  };
  let idleAt = (await still()) ? 'top' : null;
  if (!idleAt) {
    const room = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    for (const f of room > 200 ? [0.35, 0.7] : []) {
      await wheelTo(page, Math.round(room * f));
      if (await still()) { idleAt = `${Math.round(f * 100)}%`; break; }
    }
    if (room > 200) await wheelTo(page, 0);
  }

  const targets = await page.evaluate((max) => {
    const sel = 'a[href], button, [role="button"], [data-magnetic], [data-cursor], [data-gl]';
    const rank = (e) => (e.matches('[data-cursor], [data-magnetic], [data-gl]') ? 0 : e.matches('button, [role="button"]') ? 1 : e.closest('main') ? 2 : 3);
    // Utility links may answer with color alone: legal, cookie, social, small footer text.
    const utility = (e) => {
      const href = e.getAttribute('href') || '';
      if (/privacy|legal|cookie|terms|imprint|impressum|colophon/i.test(href)) return true;
      if (/\/\/(www\.)?(instagram|twitter|x|linkedin|github|dribbble|behance|vimeo|youtube|tiktok|threads|bsky|mastodon|facebook|read)\.(com|net|app|social|cv)\b/i.test(href)) return true;
      return !!e.closest('footer') && rank(e) > 0 && parseFloat(getComputedStyle(e).fontSize) < 16;
    };
    const control = 'a[href], button, [role="button"]';
    // Visible text with spaces between nodes (innerText needs layout; clones have none).
    const text = (e) => {
      const parts = [];
      const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) if (!n.parentElement.closest('[aria-hidden="true"]')) parts.push(n.textContent);
      return parts.join(' ').replace(/\s+/g, ' ').replace(/ ([,.;:!?])/g, '$1').trim();
    };
    const media = (e) => e.querySelector('img[alt]')?.getAttribute('alt') || e.querySelector('[role="img"][aria-label]')?.getAttribute('aria-label') || '';
    const seen = new Set();
    const picked = [];
    const all = [...document.querySelectorAll(sel)].filter((e) => {
      if (e.closest('[aria-hidden="true"], [hidden], #cursor, #curtain, #loader, [data-shoot-loader]')) return false;
      // An image or cursor zone inside a link is tested through that link.
      if (!e.matches(control) && e.parentElement?.closest(control)) return false;
      const r = e.getBoundingClientRect();
      return r.width > 4 && r.height > 4 && getComputedStyle(e).visibility !== 'hidden';
    });
    all.sort((a, b) => rank(a) - rank(b));
    for (const e of all) {
      const sig = `${e.tagName}.${[...e.classList].sort().join('.')}|${e.closest('header, nav, footer, main')?.tagName || ''}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      e.setAttribute('data-qa-hover', picked.length);
      const interactive = e.matches(control);
      picked.push({
        i: picked.length,
        interactive,
        primary: interactive && !utility(e),
        label: `${e.tagName.toLowerCase()} "${(text(e) || e.getAttribute('aria-label') || media(e) || e.getAttribute('href') || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40)}"`,
      });
      if (picked.length >= max) break;
    }
    const props = ['color', 'backgroundColor', 'borderColor', 'textDecorationLine', 'textDecorationColor', 'backgroundSize', 'backgroundPosition', 'opacity', 'transform', 'translate', 'scale', 'rotate', 'clipPath', 'filter', 'letterSpacing', 'boxShadow', 'fontVariationSettings'];
    window.__hoverSnap = (e) => {
      const snap = {};
      const add = (key, el, pseudo) => { const cs = getComputedStyle(el, pseudo); for (const p of props) snap[`${key}:${p}`] = cs[p]; };
      add('self', e);
      add('before', e, '::before');
      add('after', e, '::after');
      [...e.querySelectorAll('*')].slice(0, 24).forEach((c, i) => add(`child${i}`, c));
      const cursor = document.getElementById('cursor');
      if (cursor) snap['cursor:follower'] = cursor.className;
      return snap;
    };
    return picked;
  }, hovers);

  const results = [];
  const covered = [];
  // A target can leave the page while it is being tried (an app that re-renders, an intro that ends):
  // that target is skipped, it does not fail the page.
  const one = async (t) => {
    const loc = page.locator(`[data-qa-hover="${t.i}"]`);
    if (!(await loc.count())) throw new Error('gone');
    await loc.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(900);
    const box = await loc.boundingBox();
    if (!box || box.y + box.height < 0 || box.y > 900) return;
    const at = { x: box.x + box.width * 0.35, y: box.y + box.height * 0.4 };
    const hit = await loc.evaluate((e, { x, y }) => { const h = document.elementFromPoint(x, y); return !!h && (h === e || e.contains(h)); }, at);
    if (!hit) { covered.push(t.label); return; }
    const away = box.x > 720 ? { x: 2, y: 450 } : { x: 1438, y: 450 };
    await page.mouse.move(away.x, away.y);
    await page.waitForTimeout(600);
    const x = Math.max(0, box.x - 24);
    const y = Math.max(0, box.y - 24);
    const clip = { x, y, width: Math.min(box.x + box.width + 24, 1440) - x, height: Math.min(box.y + box.height + 24, 900) - y };
    const restStyle = await loc.evaluate((e) => window.__hoverSnap(e));
    const rest1 = await page.screenshot({ clip });
    await page.waitForTimeout(700);
    const rest2 = await page.screenshot({ clip });
    await page.mouse.move(at.x, at.y, { steps: 8 });
    await page.waitForTimeout(700);
    const hoverStyle = await loc.evaluate((e) => window.__hoverSnap(e));
    const hovered = await page.screenshot({ clip });
    // Pixels are judged inside the target's own box: the saved pairs keep a margin for context,
    // but a moving neighbour in that margin must not hide a dead link.
    const ox = Math.max(0, Math.round(box.x - x));
    const oy = Math.max(0, Math.round(box.y - y));
    const own = {
      x: ox, y: oy,
      width: Math.max(1, Math.floor(Math.min(box.x + box.width, x + clip.width) - x) - ox),
      height: Math.max(1, Math.floor(Math.min(box.y + box.height, y + clip.height) - y) - oy),
    };
    const noise = await diff(rest1, rest2, own);
    const pixels = await diff(rest2, hovered, own) > Math.max(0.01, noise * 2);
    const changed = [...new Set(Object.keys(restStyle).filter((k) => restStyle[k] !== hoverStyle[k]).map((k) => k.split(':')[1]))];
    const react = changed.length ? (changed.every((p) => COLOR_PROPS.has(p)) ? 'color' : 'moves')
      : pixels ? 'pixels' : noise > 0.05 ? 'masked' : 'none';
    const n = `h-${String(results.length + 1).padStart(2, '0')}`;
    save(`${n}-rest`, rest2);
    save(`${n}-hover`, hovered);
    results.push({ shot: n, label: t.label, interactive: t.interactive, primary: t.primary, react, changed });
  };
  const gone = [];
  for (const t of targets) {
    try { await one(t); } catch { gone.push(t.label); }
  }
  await scratch.close();
  const cursorFollower = await page.evaluate(() => !!document.querySelector('#cursor.is-ready'));
  return {
    targets: results,
    noHoverChange: results.filter((r) => r.interactive && r.react === 'none').map((r) => `${r.shot} ${r.label}`),
    colorOnly: results.filter((r) => r.primary && r.react === 'color').map((r) => `${r.shot} ${r.label}`),
    covered,
    gone,
    cursorFollower,
    idleMotion: !!idleAt,
    idleAt,
  };
}

// Records frames for `ms` while `act` runs, as small JPEGs with their time from `t0`. Screenshots
// take what they take, so frames are as close as the machine allows, about 8 to 12 a second.
async function frames(page, ms, t0, act = null) {
  const out = [];
  // With an action, the first frame is taken before it starts, so the strip begins on the old state.
  if (act) { const buf = await page.screenshot({ type: 'jpeg', quality: 60, scale: 'css' }).catch(() => null); if (buf) out.push({ t: Date.now() - t0, buf }); }
  const end = Date.now() + ms;
  const acting = act ? act() : null;
  while (Date.now() < end) {
    const t = Date.now() - t0;
    const buf = await page.screenshot({ type: 'jpeg', quality: 60, scale: 'css' }).catch(() => null);
    if (buf) out.push({ t, buf });
  }
  await acting;
  return out;
}

// One PNG of up to `n` frames, 4 across, each labeled with its time and how much of the screen
// changed since the previous kept frame. Frames are spread by how much changed, not by time, so a
// 0.9 s entrance inside a 4 s recording gets most of the cells; with nothing changing, by time.
// Drawn on a blank scratch page.
async function strip(scratch, recorded, n = 12, cellW = 480) {
  const every = Math.max(1, Math.ceil(recorded.length / 60));
  const all = recorded.filter((_, i) => i % every === 0 || i === recorded.length - 1);
  const cum = [0];
  for (let i = 1; i < all.length; i++) cum.push(cum[i - 1] + await pxDiff(scratch, all[i - 1].buf, all[i].buf));
  const total = cum.at(-1);
  const k = Math.min(n, all.length);
  const idx = new Set([0, all.length - 1]);
  for (let j = 1; idx.size < k && j < k - 1; j++) {
    const target = total > 0.005 ? (total * j) / (k - 1) : null;
    idx.add(target === null ? Math.round((j * (all.length - 1)) / (k - 1)) : cum.findIndex((c) => c >= target));
  }
  for (let i = 1; idx.size < k && i < all.length; i++) idx.add(i);
  const picked = [...idx].sort((a, b) => a - b).map((i) => all[i]);
  const changes = [0];
  for (let i = 1; i < picked.length; i++) changes.push(await pxDiff(scratch, picked[i - 1].buf, picked[i].buf));
  const b64 = await scratch.evaluate(async ([frames, cellW]) => {
    const imgs = await Promise.all(frames.map(async (f) => { const i = new Image(); i.src = `data:image/jpeg;base64,${f.b64}`; await i.decode(); return i; }));
    const cellH = Math.round(cellW * imgs[0].height / imgs[0].width);
    const cols = 4, rows = Math.ceil(imgs.length / cols), label = 22, gap = 6;
    const c = new OffscreenCanvas(cols * (cellW + gap) + gap, rows * (cellH + label + gap) + gap);
    const x = c.getContext('2d');
    x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height);
    x.font = '14px monospace'; x.textBaseline = 'middle';
    imgs.forEach((img, i) => {
      const cx = gap + (i % cols) * (cellW + gap), cy = gap + Math.floor(i / cols) * (cellH + label + gap);
      x.fillStyle = '#eee';
      x.fillText(`${(frames[i].t / 1000).toFixed(2)} s   changed ${(frames[i].change * 100).toFixed(1)}%`, cx + 4, cy + label / 2);
      x.drawImage(img, cx, cy + label, cellW, cellH);
    });
    const blob = await c.convertToBlob({ type: 'image/png' });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }, [picked.map((f, i) => ({ t: f.t, b64: f.buf.toString('base64'), change: changes[i] })), cellW]);
  return { png: Buffer.from(b64, 'base64'), times: picked.map((f) => f.t), changes: changes.map((c) => Math.round(c * 1000) / 1000) };
}

// `desktop`: every pass except the throttled phone; `mobile`: the throttled phone; `extras`: the
// keyboard, hover and --nav passes. A crawl calls this twice per page: first without the phone (in
// parallel with other pages), then with only the phone, passing the first call's report.
// How many scroll steps cover a page: `max` px of scrolling, `view` px on screen, at most `cap` steps.
const stepsFor = (max, view, cap) => (max <= 8 ? 0 : fixedSteps ?? Math.max(1, Math.min(cap, Math.ceil(max / view))));
const seenShare = (frames, view, height) => ({ frames, share: Math.round(Math.min(1, (frames * view) / Math.max(1, height)) * 100) / 100 });

async function shootPage(browser, axeSource, url, out, { desktop: doDesktop = true, mobile: doMobile = true, extras = true, report: prior = null } = {}) {
  fs.mkdirSync(out, { recursive: true });
  if (!prior) for (const f of fs.readdirSync(out)) if (f.endsWith('.png')) fs.rmSync(path.join(out, f));
  const report = prior ?? { url, errors: [], failed: [], desktop: {}, mobile: {}, files: [], notes: [] };
  const shot = async (page, name) => {
    const file = path.join(out, `${name}.png`);
    await page.screenshot({ path: file });
    report.files.push(file);
  };
  // A scroll frame, unless the page ignored the scroll: the same picture at the same place. Two blank
  // screens in a row are kept, because the gap is a finding.
  let last = null;
  const look = async (page) => ({ buf: await page.screenshot(), y: await page.evaluate(() => Math.round(scrollY)) });
  const shotIfNew = async (page, name) => {
    const now = await look(page);
    const same = last && now.y === last.y && now.buf.equals(last.buf);
    last = now;
    if (!same) save(name, now.buf);
    return !same;
  };
  const save = (name, buf) => {
    const file = path.join(out, `${name}.png`);
    fs.writeFileSync(file, buf);
    report.files.push(file);
  };
  // Shooting a missing URL on purpose (to review the 404 page) is not an error.
  const expect404 = /(?:^|\/)(?:404|not-?found)(?:\.html?)?\/?$|\/__shoot-missing-page/i.test(new URL(url).pathname);
  const watch = (page, tag) => {
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      if (expect404 && /status of 404/.test(m.text())) return;
      report.errors.push(`[${tag}] ${m.text()}`);
    });
    page.on('pageerror', (e) => report.errors.push(`[${tag}] pageerror: ${e.message}`));
    // A browser cancels a video it only needed the start of; that is not a failure.
    page.on('requestfailed', (r) => r.resourceType() === 'media' && /ERR_ABORTED/.test(r.failure()?.errorText || '') ? null : report.failed.push(`[${tag}] ${r.url()} ${r.failure()?.errorText}`));
    page.on('response', (r) => {
      if (r.status() < 400) return;
      if (expect404 && r.status() === 404 && r.request().resourceType() === 'document') return;
      report.failed.push(`[${tag}] ${r.status()} ${r.url()}`);
    });
  };

  // What the first desktop and phone pass learned about the loader and start screen. The 404 has no start
  // screen to wait for. When the desktop pass found none, the phone passes look for a short while only:
  // 8 s on the slowed-down phone, 3 s on the others.
  const memo = expect404 ? { gated: false } : {};
  const phoneMemo = expect404 ? { gated: false } : {};
  const phonePatience = (short) => { phoneMemo.patience = report.desktop.starts?.length === 0 ? short : 45000; };
  // Desktop
  let introMs = 0; // from the page being ready (loaded, loader gone) to the hero frame
  if (doDesktop) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(vitalsScript);
    const page = await ctx.newPage();
    watch(page, 'desktop');
    const t0 = Date.now();
    report.desktop.loadMs = await open(page, url, t0);
    const loader = await findLoader(page);
    report.desktop.loader = loader;
    await page.waitForTimeout(400);
    await shot(page, 'd-00-firstpaint');
    const got = await ready(page, 8000, 45000, memo, (gate, i) => shot(page, `d-00-start${i ? i + 1 : ''}`));
    if (!got.loaderOver) report.errors.push('[desktop] loader still present after 45s');
    report.desktop.starts = got.starts;
    for (const st of got.starts) if (!st.passed) report.errors.push(`[desktop] start screen still present after pressing "${st.text}"`);
    // A screen only a person may answer (an age or date-of-birth check): shot as it is, and said so.
    const wall = await page.evaluate(`(${wallScan})()`).catch(() => null);
    if (wall) report.errors.push(`[desktop] ${wall} on screen: it is the visitor's to answer, so nothing behind it was shot`);
    const readyAt = Date.now();
    report.desktop.loaderMs = loader ? await loaderTime(page, got, t0) : null;
    report.desktop.settledMs = (await settle(page, t0, 1600, 8000)).settledMs;
    introMs = Date.now() - readyAt;
    await shot(page, 'd-01-hero');
    report.desktop.vitals = await vitals(page);
    // Which renderer drew WebGL: a software one (SwiftShader) can be why a 3D site shows a wall or a stuck loader.
    report.desktop.renderer = await page.evaluate(() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl');
        const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
        return gl ? String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).slice(0, 120) : null;
      } catch { return null; }
    }).catch(() => null);
    await page.mouse.move(720, 450);
    const m = await metrics(page);
    report.desktop = { ...report.desktop, ...m };
    const max = m.height - 900;
    const steps = stepsFor(max, 900, extras ? 12 : 8);
    let shown = 1;
    last = await look(page);
    for (let i = 1; i <= steps; i++) {
      await wheelTo(page, Math.round((max * i) / steps));
      if (await shotIfNew(page, `d-${String(i + 1).padStart(2, '0')}-scroll`)) shown++;
    }
    report.desktop.seen = seenShare(shown, 900, m.height);
    // FPS while scrolling back up through the page
    const fpsP = fps(page, 2500);
    for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, -500); await page.waitForTimeout(120); }
    report.desktop.scrollFps = await fpsP;
    if (nav && extras) {
      await wheelTo(page, 0);
      // Up to four links to other pages on this site, relative or absolute. Some can't be
      // clicked (inside a carousel, an off-canvas menu), so each gets a short try.
      const links = await page.evaluate(() => {
        const out = [];
        for (const a of document.querySelectorAll('a[href]')) {
          const u = new URL(a.href, location.href);
          if (u.origin !== location.origin || u.pathname === location.pathname || a.target === '_blank' || a.hasAttribute('download')) continue;
          if (/\.(?!html?$)[a-z0-9]{2,5}$/i.test(u.pathname) || out.some((l) => l.path === u.pathname)) continue;
          a.setAttribute('data-qa-nav', out.length);
          out.push({ i: out.length, path: u.pathname });
          if (out.length >= 4) break;
        }
        return out;
      });
      let href = null;
      let clickNav = null;
      for (const l of links) {
        const link = page.locator(`[data-qa-nav="${l.i}"]`);
        try {
          await link.scrollIntoViewIfNeeded({ timeout: 3000 });
          await page.waitForTimeout(800);
          // A trial click checks the link can be clicked without clicking it; the real click happens
          // inside the recording below, so the strip starts on this page, before any exit animation.
          await link.click({ timeout: 3000, trial: true });
          href = l.path;
          clickNav = () => link.click({ timeout: 3000 }).catch(() => link.evaluate((a) => a.click()));
          break;
        } catch {}
      }
      if (!href) report.notes.push(`--nav: no link to another page could be clicked (tried ${links.map((l) => l.path).join(', ') || 'none found'})`);
      if (href) {
        // The transition as a strip of timed frames from the click (d-90-transition.png).
        const tr = await frames(page, 1600, Date.now(), clickNav);
        if (tr.length >= 2) {
          const scratch = await ctx.newPage();
          const st = await strip(scratch, tr).finally(() => scratch.close());
          save('d-90-transition', st.png);
          report.motion = { ...report.motion, transition: { frames: tr.length, spanMs: tr.at(-1).t - tr[0].t, times: st.times, changed: st.changes } };
        }
        await page.waitForURL((u) => u.pathname.startsWith(href.replace(/\/$/, '')), { timeout: 8000 }).catch(() => report.errors.push(`[nav] did not reach ${href}`));
        await page.waitForTimeout(2200);
        // A slow page after navigating must not cost the rest of the run (phone, keyboard, reduced motion).
        await shot(page, 'd-91-after-nav').catch((e) => report.notes.push(`--nav: no d-91 shot (${e.message.split('\n')[0]})`));
        report.desktop.nav = { href, scrollYAfter: await page.evaluate(() => scrollY), title: await page.title() };
        await page.goBack({ timeout: 10000 }).catch(() => report.notes.push('--nav: going back did not finish loading within 10 s'));
        await page.waitForTimeout(2500);
        await shot(page, 'd-92-back').catch((e) => report.notes.push(`--nav: no d-92 shot after going back (${e.message.split('\n')[0]})`));
      }
    }
    await ctx.close();
  }

  // Fresh desktop loads below wait as long as the desktop pass did between the page being ready
  // and the hero frame, so their frames don't land mid-intro either. With a loading screen, its end
  // already marks the intro's end, and the fixed wait covers the hero's entrance.
  const introWait = (fixed) => (report.desktop.loaderMs != null ? fixed : Math.max(fixed, introMs));

  // Keyboard: a fresh load, then Tab from the top of the page.
  if (doDesktop && extras) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    watch(page, 'keyboard');
    await open(page, url, Date.now());
    await ready(page, 8000, 45000, memo);
    await page.waitForTimeout(introWait(1600));
    report.keyboard = await keyboard(page, shot);
    await ctx.close();
  }

  // Hover: a fresh load, the pointer still for a moment, then onto each target.
  if (doDesktop && extras) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    watch(page, 'hover');
    await open(page, url, Date.now());
    await ready(page, 8000, 45000, memo);
    await page.waitForTimeout(introWait(2200));
    const { idleMotion, idleAt, ...h } = await hover(page, save);
    report.desktop.idleMotion = idleMotion;
    report.desktop.idleAt = idleAt;
    report.hover = h;
    await ctx.close();
  }

  // Motion: the intro as it plays from navigation, then a wheel scroll, as frame strips.
  if (doDesktop && extras && motionOn) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const scratch = await ctx.newPage();
    watch(page, 'motion');
    try {
      const t0 = Date.now();
      await page.goto(url, { waitUntil: 'commit', timeout: 60000 });
      const intro = await frames(page, 4000, t0);
      await ready(page, 8000, 45000, memo);
      await page.waitForTimeout(introWait(1000));
      await page.mouse.move(720, 450);
      const s0 = Date.now();
      const scroll = await frames(page, 2600, s0, async () => { for (let i = 0; i < 16; i++) { await page.mouse.wheel(0, 110); await page.waitForTimeout(90); } });
      report.motion = { ...report.motion };
      for (const [name, file, all] of [['intro', 'd-80-motion-intro', intro], ['scroll', 'd-81-motion-scroll', scroll]]) {
        if (all.length < 2) { report.notes.push(`motion: too few ${name} frames to make a strip`); continue; }
        const st = await strip(scratch, all);
        save(file, st.png);
        report.motion[name] = { frames: all.length, spanMs: all.at(-1).t - all[0].t, times: st.times, changed: st.changes };
      }
    } catch (e) {
      report.notes.push(`motion: skipped (${e.message.split('\n')[0]})`);
    }
    await ctx.close();
  }

  // Mobile, on a mid-range phone: 4x CPU slowdown and slow 4G, like Lighthouse's mobile run.
  if (doMobile) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript(vitalsScript);
    const page = await ctx.newPage();
    watch(page, 'mobile');
    if (throttle) {
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
    }
    const t0 = Date.now();
    const loadMs = await open(page, url, t0, 60000);
    const loader = await findLoader(page);
    phonePatience(8000);
    const got = await ready(page, 20000, 90000, phoneMemo);
    if (!got.loaderOver) report.errors.push('[mobile] loader still present after 90s');
    for (const st of got.starts) if (!st.passed) report.errors.push(`[mobile] start screen still present after pressing "${st.text}"`);
    const loaderMs = loader ? await loaderTime(page, got, t0) : null;
    const { settledMs } = await settle(page, t0, 1800, 8000);
    await shot(page, 'm-01-hero');
    // Tap up to three controls that open or toggle something in place (menus, accordions,
    // tabs), never links or submit buttons, so the page stays put. Feeds vitals.inpMs.
    const taps = await page.evaluate(() => {
      const picks = [...document.querySelectorAll('button:not([type="submit"]), [role="button"], summary, [aria-expanded]')]
        .filter((e) => !e.closest('form') && !e.closest('a') && e.getBoundingClientRect().width > 0)
        .slice(0, 3);
      picks.forEach((e, i) => e.setAttribute('data-qa-tap', i));
      return picks.length;
    });
    for (let i = 0; i < taps; i++) {
      await page.locator(`[data-qa-tap="${i}"]`).tap({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(600);
      // Close whatever opened so the next shots show the page, not a menu.
      await page.keyboard.press('Escape').catch(() => {});
      await page.locator(`[data-qa-tap="${i}"][aria-expanded="true"]`).tap({ timeout: 1500 }).catch(() => {});
      await page.waitForTimeout(300);
    }
    if (taps) { await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400); }
    const v = await vitals(page);
    v.taps = taps;
    report.mobile = { throttled: throttle, loadMs, loader, loaderMs, starts: got.starts, settledMs, vitals: v, ...(await metrics(page)) };
    report.mobile.scrollFps = await fps(page, 2500, 6);
    await page.evaluate(() => scrollTo(0, 0));
    const view = await page.evaluate(() => innerHeight); // taller than 844 on a page with no viewport meta
    const max = report.mobile.height - view;
    const steps = Math.min(stepsFor(max, view, extras ? 10 : 6), 10);
    let shown = 1;
    last = await look(page);
    for (let i = 1; i <= steps; i++) {
      await page.evaluate((y) => scrollTo(0, y), Math.round((max * i) / steps));
      await page.waitForTimeout(1500);
      if (await shotIfNew(page, `m-${String(i + 1).padStart(2, '0')}-scroll`)) shown++;
    }
    report.mobile.seen = seenShare(shown, view, report.mobile.height);
    await ctx.close();
  }

  // Small phone (360 px, a common Android width) and a phone held sideways (844 x 390),
  // unthrottled: is the layout composed at both, and does the first screen still show its
  // headline? Added by showpiece for mobile web.
  for (const [key, prefix, vp] of doDesktop ? [['small', 's', { width: 360, height: 800 }], ['landscape', 'l', { width: 844, height: 390 }]] : []) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    watch(page, key);
    const t0 = Date.now();
    await open(page, url, t0);
    phonePatience(3000);
    await ready(page, 20000, 90000, phoneMemo);
    await settle(page, t0, 1200, 6000);
    await shot(page, `${prefix}-01-hero`);
    const m = await metrics(page);
    const firstScreen = await page.evaluate(() => {
      const h = document.querySelector('h1');
      if (!h) return { h1Visible: null };
      const r = h.getBoundingClientRect();
      return { h1Visible: r.top < innerHeight && r.bottom > 0, h1Lines: Math.round(r.height / (parseFloat(getComputedStyle(h).lineHeight) || r.height)) };
    });
    report[key] = { viewport: vp, overflowX: m.overflowX, offenders: m.offenders, smallTargets: m.smallTargets, ...firstScreen };
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight / 2));
    await page.waitForTimeout(800);
    await shot(page, `${prefix}-02-mid`);
    await ctx.close();
  }

  // Reduced motion: content must be fully visible with no animation. Also the axe pass, since
  // every text is in its final state here.
  if (doDesktop) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    watch(page, 'reduced');
    const t0 = Date.now();
    await open(page, url, Date.now());
    if (memo.gated || memo.loaderEnded) await ready(page, 8000, 45000, memo);
    // `moving`: the screen was still changing 1.5 s after load, with reduced motion requested.
    const { changing: moving } = await settle(page, t0, 1500, 4000);
    await shot(page, 'r-01-hero');
    report.reduced = await page.evaluate(() => ({
      hiddenText: [...document.querySelectorAll('h1,h2,h3,p,a')].filter((e) => {
        const cs = getComputedStyle(e);
        return e.getBoundingClientRect().height > 0 && (cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05);
      }).length,
    }));
    report.reduced.moving = moving;
    report.a11y = await a11y(page, axeSource).catch((e) => ({ skipped: `axe failed: ${e.message}` }));
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight / 2));
    await page.waitForTimeout(600);
    await shot(page, 'r-02-mid');
    await ctx.close();
  }

  if (!doMobile) { fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2)); return report; }
  if (!extras) report.notes.push('keyboard, hover and --nav run on the home page of a crawl only (--full runs them on every page), so keyboard, hover and idleMotion are absent here');
  report.notes.push('mobile.vitals.inpMs: the slowest tap-to-next-paint among up to three in-place controls tapped on the throttled phone (mobile.vitals.taps), a lab stand-in for INP; null when nothing was tapped. small (s-*) is 360 x 800 and landscape (l-*) is 844 x 390, both unthrottled');
  report.notes.push('desktop.seen and mobile.seen: the scroll frames taken, and the share of the page height they show (1 is all of it). Nothing is known about the rest');
  report.notes.push('desktop FPS runs headless on a software GPU: treat it as a floor, not a measurement of real hardware');
  if (throttle) report.notes.push('mobile runs at 4x CPU slowdown on slow 4G: mobile.vitals and mobile.scrollFps are the numbers that count');
  report.notes.push('loadMs: ms from navigation to the load event, null if it had not fired after 30 s (desktop) or 60 s (phone); a heavy page takes long, while visitors see content at vitals.lcpMs. loader: the loading screen found (#loader, or a fixed full-screen overlay with a loader-like name or a 0 to 100 readout) and how; loaderMs: ms until it ended, null when there was none. A loader with no name, no readout and no "loading" text is not detected: check d-00-firstpaint. starts: the start-screen controls pressed to get in (text, element, whether the screen went away); d-00-start shows the screen before the press. renderer: what drew WebGL');
  report.notes.push('settledMs: ms from navigation by which the first screen stopped changing, never before the fixed wait. null: still changing at the cap, either a long intro or continuous motion (a live shader, video); d-01-hero / m-01-hero tell which. reduced.moving: the screen was still changing 1.5 s after load with reduced motion on');
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  return report;
}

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
  // pages running beside it carry on.
  const attempt = async (t, opts) => {
    const before = new Set(browser.contexts());
    try {
      reports.set(t.name, await shootPage(browser, axeSource, t.url, path.join(outRoot, t.name), { ...opts, report: reports.get(t.name) }));
    } catch (e) {
      const why = e.message.split('\n')[0];
      console.error(`  ${t.name} failed: ${why}`);
      failed.set(t.name, why);
      for (const c of browser.contexts()) if (!before.has(c)) await c.close().catch(() => {});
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
  const report = await shootPage(browser, axeSource, url, outRoot);
  console.log(JSON.stringify({ ...report, files: `${report.files.length} screenshots in ${outRoot}` }, null, 2));
}
await browser.close();
