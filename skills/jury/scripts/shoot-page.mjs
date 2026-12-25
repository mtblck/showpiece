// Shoots one page: a visitor on a desktop, on a phone and with reduced motion, each a pass with its own
// browser context, all writing into one report. shoot.mjs decides which pages and which passes.
import fs from 'node:fs';
import path from 'node:path';
import { wallScan } from './gate.mjs';
import { findLoader, loaderTime, open, ready, settle, vitals, vitalsScript } from './arrive.mjs';
import { a11y, fps, hover, keyboard, metrics, wheelTo } from './probes.mjs';
import { frames, strip } from './strips.mjs';

// How many scroll steps cover a page: `max` px of scrolling, `view` px on screen, at most `cap` steps.
export const stepsFor = (max, view, cap, fixed) => (max <= 8 ? 0 : fixed ?? Math.max(1, Math.min(cap, Math.ceil(max / view))));
export const seenShare = (frames, view, height) => ({ frames, share: Math.round(Math.min(1, (frames * view) / Math.max(1, height)) * 100) / 100 });

// Saves frames into `out` and lists them, and every problem the page logs, in the report.
function recorder(report, out, expect404) {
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
  const mark = async (page) => { last = await look(page); };
  const save = (name, buf) => {
    const file = path.join(out, `${name}.png`);
    fs.writeFileSync(file, buf);
    report.files.push(file);
  };
  // Each problem is listed once per device, though the phone is opened twice.
  const note = (list, line) => { if (!list.includes(line)) list.push(line); };
  const watch = (page, tag) => {
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      if (expect404 && /status of 404/.test(m.text())) return;
      note(report.errors, `[${tag}] ${m.text()}`);
    });
    page.on('pageerror', (e) => note(report.errors, `[${tag}] pageerror: ${e.message}`));
    // A browser cancels a video it only needed the start of; that is not a failure.
    page.on('requestfailed', (r) => r.resourceType() === 'media' && /ERR_ABORTED/.test(r.failure()?.errorText || '') ? null : note(report.failed, `[${tag}] ${r.url()} ${r.failure()?.errorText}`));
    page.on('response', (r) => {
      if (r.status() < 400) return;
      if (expect404 && r.status() === 404 && r.request().resourceType() === 'document') return;
      note(report.failed, `[${tag}] ${r.status()} ${r.url()}`);
    });
  };
  return { shot, shotIfNew, mark, save, watch };
}

// How long the phone passes look for a start screen: a short while when the desktop pass found none.
const phonePatience = ({ report, phoneMemo }, short) => { phoneMemo.patience = report.desktop.starts?.length === 0 ? short : 45000; };
// Fresh desktop loads wait as long as the desktop pass did between the page being ready and the hero frame,
// so their frames don't land mid-intro either. With a loading screen, its end already marks the intro's
// end, and the fixed wait covers the hero's entrance.
const introWait = ({ report, introMs }, fixed) => (report.desktop.loaderMs != null ? fixed : Math.max(fixed, introMs));

async function desktopPass(s) {
  const { browser, url, extras, settings, report, memo, watch, shot, shotIfNew, mark } = s;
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
  s.introMs = Date.now() - readyAt;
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
  const steps = stepsFor(max, 900, extras ? 12 : 8, settings.steps);
  let shown = 1;
  await mark(page);
  for (let i = 1; i <= steps; i++) {
    await wheelTo(page, Math.round((max * i) / steps));
    if (await shotIfNew(page, `d-${String(i + 1).padStart(2, '0')}-scroll`)) shown++;
  }
  report.desktop.seen = seenShare(shown, 900, m.height);
  // FPS while scrolling back up through the page
  const fpsP = fps(page, 2500);
  for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, -500); await page.waitForTimeout(120); }
  report.desktop.scrollFps = await fpsP;
  if (settings.nav && extras) await followLink(page, ctx, s);
  await ctx.close();
}

// Follows one link to another page of the site and comes back, with the transition as a strip.
async function followLink(page, ctx, { report, shot, save }) {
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

// Keyboard: a fresh load, then Tab from the top of the page.
async function keyboardPass(s) {
  const { browser, url, settings, report, memo, watch, shot } = s;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page, 'keyboard');
  await open(page, url, Date.now());
  await ready(page, 8000, 45000, memo);
  await page.waitForTimeout(introWait(s, 1600));
  report.keyboard = await keyboard(page, shot, settings.tabs);
  await ctx.close();
}

// Hover: a fresh load, the pointer still for a moment, then onto each target.
async function hoverPass(s) {
  const { browser, url, settings, report, memo, watch, save } = s;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page, 'hover');
  await open(page, url, Date.now());
  await ready(page, 8000, 45000, memo);
  await page.waitForTimeout(introWait(s, 2200));
  const { idleMotion, idleAt, ...h } = await hover(page, save, settings.hovers);
  report.desktop.idleMotion = idleMotion;
  report.desktop.idleAt = idleAt;
  report.hover = h;
  await ctx.close();
}

// Motion: the intro as it plays from navigation, then a wheel scroll, as frame strips.
async function motionPass(s) {
  const { browser, url, report, memo, watch, save } = s;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const scratch = await ctx.newPage();
  watch(page, 'motion');
  try {
    const t0 = Date.now();
    await page.goto(url, { waitUntil: 'commit', timeout: 60000 });
    const intro = await frames(page, 4000, t0);
    await ready(page, 8000, 45000, memo);
    await page.waitForTimeout(introWait(s, 1000));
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

async function phoneScroll(page, height, { extras, settings, mark, shotIfNew }) {
  const view = await page.evaluate(() => innerHeight); // taller than 844 on a page with no viewport meta
  const max = height - view;
  const steps = Math.min(stepsFor(max, view, extras ? 10 : 6, settings.steps), 10);
  let shown = 1;
  await mark(page);
  for (let i = 1; i <= steps; i++) {
    await page.evaluate((y) => scrollTo(0, y), Math.round((max * i) / steps));
    await page.waitForTimeout(1500);
    if (await shotIfNew(page, `m-${String(i + 1).padStart(2, '0')}-scroll`)) shown++;
  }
  return seenShare(shown, view, height);
}

// Mobile, on a mid-range phone: 4x CPU slowdown and slow 4G, like Lighthouse's mobile run.
async function phonePass(s) {
  const { browser, url, settings, report, phoneMemo, watch, shot } = s;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(vitalsScript);
  const page = await ctx.newPage();
  watch(page, 'mobile');
  if (settings.throttle) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  }
  const t0 = Date.now();
  const loadMs = await open(page, url, t0, 60000);
  const loader = await findLoader(page);
  phonePatience(s, 8000);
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
  report.mobile = { throttled: settings.throttle, loadMs, loader, loaderMs, starts: got.starts, settledMs, vitals: v, ...(await metrics(page)) };
  if (s.scrolledApart && report.phoneSeen) { report.mobile.seen = report.phoneSeen; delete report.phoneSeen; }
  report.mobile.scrollFps = await fps(page, 2500, 6);
  await page.evaluate(() => scrollTo(0, 0));
  if (!s.scrolledApart) report.mobile.seen = await phoneScroll(page, report.mobile.height, s);
  await ctx.close();
}

// The phone's scroll frames show layout, not speed, so they are taken on a phone at full speed beside the
// other passes, and only the timed load runs alone.
async function phoneScrollPass(s) {
  const { browser, url, report, phoneMemo, watch } = s;
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  watch(page, 'mobile');
  const t0 = Date.now();
  await open(page, url, t0);
  phonePatience(s, 3000);
  await ready(page, 20000, 90000, phoneMemo);
  await settle(page, t0, 1200, 6000);
  const seen = await phoneScroll(page, (await metrics(page)).height, s);
  if (s.doMobile) report.mobile.seen = seen; else report.phoneSeen = seen;
  await ctx.close();
}

// Small phone (360 px, a common Android width) and a phone held sideways (844 x 390),
// unthrottled: is the layout composed at both, and does the first screen still show its
// headline? Added by showpiece for mobile web.
async function smallPass(s) {
  const { browser, url, report, watch, shot, phoneMemo } = s;
  for (const [key, prefix, vp] of [['small', 's', { width: 360, height: 800 }], ['landscape', 'l', { width: 844, height: 390 }]]) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    watch(page, key);
    const t0 = Date.now();
    await open(page, url, t0);
    phonePatience(s, 3000);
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
}

// Reduced motion: content must be fully visible with no animation. Also the axe pass, since
// every text is in its final state here.
async function reducedPass(s) {
  const { browser, url, axeSource, report, memo, watch, shot } = s;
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

// What each number means, for whoever reads report.json.
function explain(report, { extras, settings }) {
  if (!extras) report.notes.push('keyboard, hover and --nav run on the home page of a crawl only (--full runs them on every page), so keyboard, hover and idleMotion are absent here');
  report.notes.push('mobile.vitals.inpMs: the slowest tap-to-next-paint among up to three in-place controls tapped on the throttled phone (mobile.vitals.taps), a lab stand-in for INP; null when nothing was tapped. small (s-*) is 360 x 800 and landscape (l-*) is 844 x 390, both unthrottled');
  report.notes.push('desktop.seen and mobile.seen: the scroll frames taken, and the share of the page height they show (1 is all of it). Nothing is known about the rest');
  report.notes.push('desktop FPS runs headless on a software GPU: treat it as a floor, not a measurement of real hardware');
  if (settings.throttle) report.notes.push('mobile runs at 4x CPU slowdown on slow 4G: mobile.vitals and mobile.scrollFps are the numbers that count');
  report.notes.push('loadMs: ms from navigation to the load event, null if it had not fired after 30 s (desktop) or 60 s (phone); a heavy page takes long, while visitors see content at vitals.lcpMs. loader: the loading screen found (#loader, or a fixed full-screen overlay with a loader-like name or a 0 to 100 readout) and how; loaderMs: ms until it ended, null when there was none. A loader with no name, no readout and no "loading" text is not detected: check d-00-firstpaint. starts: the start-screen controls pressed to get in (text, element, whether the screen went away); d-00-start shows the screen before the press. renderer: what drew WebGL');
  report.notes.push('settledMs: ms from navigation by which the first screen stopped changing, never before the fixed wait. null: still changing at the cap, either a long intro or continuous motion (a live shader, video); d-01-hero / m-01-hero tell which. reduced.moving: the screen was still changing 1.5 s after load with reduced motion on');
}

// `desktop`: every pass except the throttled phone; `mobile`: the throttled phone; `extras`: the
// keyboard, hover and --nav passes. A crawl calls this twice per page: first without the phone (in
// parallel with other pages), then with only the phone, passing the first call's report.
// settings: { steps, tabs, hovers, nav, throttle, motion, start }, from shoot.mjs's flags.
export async function shootPage(browser, axeSource, url, out, settings, { desktop: doDesktop = true, mobile: doMobile = true, extras = true, report: prior = null } = {}) {
  fs.mkdirSync(out, { recursive: true });
  if (!prior) for (const f of fs.readdirSync(out)) if (f.endsWith('.png')) fs.rmSync(path.join(out, f));
  const report = prior ?? { url, errors: [], failed: [], desktop: {}, mobile: {}, files: [], notes: [] };
  // Shooting a missing URL on purpose (to review the 404 page) is not an error.
  const expect404 = /(?:^|\/)(?:404|not-?found)(?:\.html?)?\/?$|\/__shoot-missing-page/i.test(new URL(url).pathname);
  // What the first desktop and phone pass learned about the loader and start screen, for the passes after
  // them. The 404 has no start screen to wait for.
  const fresh = () => (expect404 || !settings.start ? { gated: false } : {});
  const s = {
    browser, axeSource, url, settings, extras, report, doMobile, memo: fresh(), phoneMemo: fresh(),
    introMs: 0, // from the page being ready (loaded, loader gone) to the hero frame
    scrolledApart: doDesktop || !!report.phoneSeen, // else a phone pass takes its own scroll frames
    ...recorder(report, out, expect404),
  };
  if (doDesktop) await desktopPass(s);
  if (doDesktop && extras) { await keyboardPass(s); await hoverPass(s); if (settings.motion) await motionPass(s); }
  if (doMobile) await phonePass(s);
  if (doDesktop) { await phoneScrollPass(s); await smallPass(s); await reducedPass(s); }
  if (doMobile) explain(report, s);
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  return report;
}
