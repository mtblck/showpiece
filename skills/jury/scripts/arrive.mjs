// Opening a page the way a visitor meets it: the load, its loading screen, its start screen, the vitals of
// the first load, and the moment the first screen holds still. Part of shoot.mjs.
import { loaderScan } from './loader.mjs';
import { gateScan, gatePending } from './gate.mjs';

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
// memo carries what the first pass of a page learned to its later passes: { loaderEnded, gated }. gated: false
// from the start means nobody looks for a start screen (a 404, or --no-start).
export async function ready(page, base, max, memo, onStart = null) {
  const t0 = Date.now();
  const limit = () => (memo.loaderEnded === false ? base : max);
  const look = memo.gated !== false;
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
export const vitalsScript = { content: `(${vitalsInit})(${loaderScan});` };
export const vitals = (page) => page.evaluate(() => {
  const { loader, loaderEndMs, ...v } = window.__vitals;
  return { ...v, cls: Math.round(v.cls * 1000) / 1000 };
});
// The loader the init script saw, else one showing now; null if the page has none.
export const findLoader = (page) => page.evaluate(`window.__vitals?.loader || (${loaderScan})(true)`);

// How long the loading screen held, from navigation: as the page timed it, else when a look first found
// it gone. One that never went counts up to now.
export const loaderTime = async (page, got, t0) => {
  if (!got.loaderOver) return Date.now() - t0;
  return (await page.evaluate(() => window.__vitals?.loaderEndMs ?? null).catch(() => null)) ?? (got.loaderGoneAt ?? Date.now()) - t0;
};

// Opens a page the way a visitor meets it: as soon as the HTML is parsed, then up to `cap` ms
// for the load event. A heavy page on the throttled phone can take longer than any timeout to
// fire load, while visitors already see it. Returns ms from `t0` to load, or null if it never came.
export async function open(page, url, t0, cap = 30000) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  return page.waitForLoadState('load', { timeout: cap }).then(() => Date.now() - t0, () => null);
}


// Fraction of pixels that differ between two PNG buffers, decoded on a blank `scratch` page (no
// CSP). `r` limits the comparison to a region of the images (x, y, width, height in image pixels).
export const pxDiff = (scratch, a, b, r = null) => scratch.evaluate(async ([a, b, r]) => {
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
export async function settle(page, t0, min, max) {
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
