// The loading-screen detector shoot.mjs runs inside each page. Kept in its own file so it can be tested
// on its own; it must stay self-contained (no imports, no outer variables), because it is serialized
// into the page.
// Finds the page's loading screen: a #loader element (the site skill's own), or any fixed overlay
// that covers at least 90% of the viewport with an opaque background and either a loader-like name
// (loader, preloader, loading, splash), a progress readout (<progress>, role=progressbar, or short
// text that is a 0 to 100 count, with or without %) or a short text that says "loading". Self-contained: it runs inside the page.
// mark: tag what it finds with data-shoot-loader, so a later check keeps following that element
// after its readout is gone. Returns { how, el } or null once the loader is hidden, faded, moved off
// more than half the screen, no longer takes clicks, or carries a class such as "loaded" or "done".
export const loaderScan = (mark) => {
  const describe = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/)[0] : '');
  const area = (e) => {
    const r = e.getBoundingClientRect();
    return Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / (innerWidth * innerHeight);
  };
  const shown = (e) => { if (e.hidden) return false; const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity >= 0.05; };
  const id = document.getElementById('loader');
  if (id && shown(id)) return { how: '#loader', el: describe(id) };
  // A marked loader is over once it stops taking clicks or its classes say so: some sites keep the
  // element on screen and turn it into the first screen of the page.
  const done = (e) => (getComputedStyle(e).pointerEvents === 'none' && e.dataset.shootLoaderPe !== 'none') || /(^|[\s_-])(loaded|done|complete|completed|finished)($|[\s_-])/i.test(typeof e.className === 'string' ? e.className : '');
  for (const e of document.querySelectorAll('[data-shoot-loader]')) if (shown(e) && area(e) >= 0.5 && !done(e)) return { how: e.dataset.shootLoader, el: describe(e) };
  if (!document.body) return null;
  for (const e of document.body.querySelectorAll(':scope > *, :scope > * > *, :scope > * > * > *')) {
    const cs = getComputedStyle(e);
    if (cs.position !== 'fixed' || !shown(e) || area(e) < 0.9) continue;
    if (e.dataset.shootLoader) continue; // followed above, and found to be over
    const bg = cs.backgroundColor.match(/[\d.]+/g);
    const opaque = cs.backgroundImage !== 'none' || (bg && (bg.length < 4 || +bg[3] >= 0.5));
    if (!opaque) continue;
    const name = /(^|[-_\s])(pre)?load(er|ing)?([-_\s]|$)|splash/i.test(`${e.id} ${typeof e.className === 'string' ? e.className : ''}`);
    const text = (e.innerText || '').trim();
    const progress = !!e.querySelector('progress, [role="progressbar"]') || (text.length <= 24 && /(^|\D)(100|0?\d?\d)\s*%|^\s*(100|0?\d?\d)\s*$/.test(text));
    const says = text.length <= 60 && /\bloading\b/i.test(text);
    if (!name && !progress && !says) continue;
    const how = progress ? 'overlay with progress' : name ? 'overlay named as a loader' : 'overlay that says loading';
    if (/(^|[\s_-])(loaded|done|complete|completed|finished)($|[\s_-])/i.test(typeof e.className === 'string' ? e.className : '')) continue;
    if (mark) { e.dataset.shootLoader = how; e.dataset.shootLoaderPe = cs.pointerEvents; }
    return { how, el: describe(e) };
  }
  return null;
};
