// What shoot.mjs measures on an open page: layout, frame rate, axe, keyboard focus and hover.
import { pxDiff } from './arrive.mjs';

// Wheel-scroll like a person so smooth-scroll libraries see real input.
export const wheelTo = async (page, y) => {
  for (let i = 0; i < 80; i++) {
    const cur = await page.evaluate(() => scrollY);
    const d = y - cur;
    if (Math.abs(d) < 8) break;
    await page.mouse.wheel(0, Math.max(-900, Math.min(900, d)));
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(1300); // let reveals finish
};
export const metrics = (page) => page.evaluate(() => {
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
export const fps = (page, ms = 2000, scrollPx = 0) => page.evaluate(([ms, scrollPx]) => new Promise((res) => {
  let n = 0; const t0 = performance.now(); let worst = 0; let last = t0;
  const f = (t) => { n++; worst = Math.max(worst, t - last); last = t; if (scrollPx) scrollBy(0, scrollPx); if (t - t0 < ms) requestAnimationFrame(f); else res({ fps: Math.round((n * 1000) / (t - t0)), worstFrameMs: Math.round(worst) }); };
  requestAnimationFrame(f);
}), [ms, scrollPx]);

// axe-core, WCAG 2.1 A/AA. Contrast failures carry the measured colors and ratio;
// "needsReview" counts text axe could not judge (usually text over images or canvas).
export async function a11y(page, axeSource) {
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
export async function keyboard(page, shot, tabs) {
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
export async function hover(page, save, hovers) {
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
