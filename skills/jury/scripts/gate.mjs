// The start-screen detector shoot.mjs runs inside each page, next to loader.mjs. It must stay
// self-contained (no imports, no outer variables), because it is serialized into the page.
// Finds the one control a visitor presses to get into a site that opens on a start screen: "Enter",
// "Start", "Click to begin", "Enter without sound". It only looks when the page is gated: the control
// sits in an overlay that covers at least 90% of the viewport, or the page is a single screen that
// cannot scroll. It never returns a form's submit button, anything in a form with fields to fill, a
// link to another site, or a consent, age, sign-in or newsletter control: those are a person's to
// answer, so the capture stops there and verify.mjs reports what it saw.
// When a start screen offers sound on and sound off, it returns the quiet one.
// "Hold to explore" comes back with hold: true, and "click anywhere" with the middle of the screen.
// Returns { how, el, text, x, y, hold } (x, y: where to press, in CSS pixels) or null.
export const gateScan = () => {
  if (!document.body) return null;
  const START = /^(?:(?:click|tap|press)(?: here| anywhere)?(?: to)? )?(?:enter|start|begin|launch|explore|discover|play|continue|proceed|skip|go|let'?s go|let'?s start|dive in)(?: (?:the |this |our )?(?:site|website|experience|journey|story|tour|world|intro|intro sequence|game))?(?: to (?:the )?(?:main )?(?:menu|site|website|experience|content|story))?(?: (?:with|without|with no) (?:sound|audio|music))?(?: now)?$/;
  // Outside an overlay, on a page that is only one screen, only the plainest wording counts: "Explore"
  // or "Play" there is as likely a menu or a showreel as a way in.
  const PLAIN = /^(?:(?:click|tap|press)(?: here| anywhere)?(?: to)? )?(?:enter|start|begin|launch)(?: (?:the |this |our )?(?:site|website|experience|journey|story|tour|world|game))?(?: to (?:the )?(?:main )?(?:menu|site|website|experience|content|story))?(?: (?:with|without|with no) (?:sound|audio|music))?(?: now)?$/;
  // "Hold to explore": the control is pressed and held, not clicked.
  const HOLD = /^(?:click|press|tap)? ?(?:and )?hold(?: down)?(?: to)? (?:enter|start|begin|explore|discover|continue|launch)(?: (?:the |this )?(?:site|website|experience|journey|story))?$/;
  // "Click anywhere to begin": there is no control, any click on the screen does it.
  const ANYWHERE = /^(?:click|tap|press) anywhere(?: to (?:enter|start|begin|explore|continue|discover|enable sound|start with sound|launch))?$/;
  const SOUND = /^(?:(?:enter|start|continue|experience|explore)? ?(?:with|without|with no|no) (?:sound|audio|music)|(?:sound|audio|music) (?:on|off)|muted?|unmuted?)$/;
  const QUIET = /without|with no|^no |off$|^muted?$/;
  const REFUSE = /cookie|consent|accept|agree|subscribe|sign ?(?:in|up)|log ?in|register|submit|i am (?:over|\d)|yes|no thanks|\d\d\+/;
  const AGE = /legal (?:drinking )?age|of legal|years? (?:of age|old)|(?:over|above|at least) (?:18|19|20|21)|\b(?:18|21)\s?\+|date of birth|birth ?(?:day|date)|are you (?:18|21)/i;
  const describe = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/)[0] : '');
  const box = (e) => {
    const r = e.getBoundingClientRect();
    const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0); const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    return { r, share: Math.max(0, w) * Math.max(0, h) / (innerWidth * innerHeight) };
  };
  const shown = (e) => {
    for (let n = e; n && n.nodeType === 1; n = n.parentElement) {
      if (n.hidden || n.getAttribute('aria-hidden') === 'true') return false;
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false;
    }
    return getComputedStyle(e).pointerEvents !== 'none';
  };
  const label = (e) => (e.innerText || e.getAttribute('aria-label') || e.value || '').replace(/[^\p{L}\p{N}'+ ]+/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const fields = 'input:not([type=hidden]):not([type=button]):not([type=submit]):not([type=reset]), textarea, select';
  // The overlay a control sits in: an ancestor (or the control itself) that is fixed or absolute, covers
  // at least 90% of the viewport and holds little text. A start screen says a line or two; a wrapper
  // that holds the whole page (smooth-scroll sites use one) says far more, and is not an overlay.
  const overlayOf = (e) => {
    for (let n = e; n && n !== document.body && n.nodeType === 1; n = n.parentElement) {
      const pos = getComputedStyle(n).position;
      if ((pos === 'fixed' || pos === 'absolute') && box(n).share >= 0.9 && (n.innerText || '').trim().length <= 600) return n;
    }
    return null;
  };
  const root = document.scrollingElement || document.documentElement;
  const locked = (e) => /hidden|clip/.test(getComputedStyle(e).overflowY);
  // One screen: the page cannot scroll, because it is no taller than the window or scrolling is switched off.
  const oneScreen = root.scrollHeight <= innerHeight + 4 || locked(document.documentElement) || locked(document.body);
  const found = [];
  const seen = new Set();
  const clickable = 'button, a[href], [role="button"], input[type="button"]';
  const consider = (e) => {
    if (seen.has(e) || !shown(e)) return;
    seen.add(e);
    const { r, share } = box(e);
    if (share <= 0 || r.width < 8 || r.height < 8) return;
    const text = label(e);
    if (!text || text.length > 40 || REFUSE.test(text)) return;
    const sound = SOUND.test(text);
    const hold = HOLD.test(text);
    const anywhere = !hold && ANYWHERE.test(text);
    if (!sound && !hold && !anywhere && !START.test(text)) return;
    const form = e.closest('form');
    if (form && (form.querySelector(fields) || e.type === 'submit')) return;
    if (e.type === 'submit' && e.tagName === 'INPUT') return;
    const over = overlayOf(e);
    const inOverlay = !!over;
    // An age or date-of-birth screen is the visitor's own answer to give, whatever its button says.
    if (AGE.test(((over || document.body).innerText || '').slice(0, 2000))) return;
    if (e.tagName === 'A') {
      const href = (e.getAttribute('href') || '').trim();
      // "#" and "#top" stay on the page; anything else has to be this site's own.
      if (href && !href.startsWith('#')) {
        let u = null;
        try { u = new URL(href, location.href); } catch { return; }
        if (!/^https?:$/.test(u.protocol) || u.origin !== location.origin) return;
        // A link to another page is navigation, which the crawl already follows.
        if (u.pathname !== location.pathname || u.search !== location.search) return;
      }
    }
    if (!inOverlay && !oneScreen) return;
    if (!inOverlay && !sound && !hold && !anywhere && !PLAIN.test(text)) return;
    const x = Math.round(Math.max(r.left, 0) + (Math.min(r.right, innerWidth) - Math.max(r.left, 0)) / 2);
    const y = Math.round(Math.max(r.top, 0) + (Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / 2);
    // Something else on top of it takes the click, so a visitor could not press it yet.
    const top = document.elementFromPoint(x, y);
    if (!anywhere && top && top !== e && !e.contains(top) && !top.contains(e)) return;
    const where = inOverlay ? 'in a full-screen overlay' : 'on a one-screen page';
    if (anywhere) { found.push({ how: `"click anywhere" prompt ${where}`, el: describe(e), text, x: Math.round(innerWidth / 2), y: Math.round(innerHeight / 2), sound: false, hold: false }); return; }
    found.push({ how: `${hold ? 'press-and-hold control' : 'start control'} ${where}`, el: describe(e), text, x, y, sound, hold });
  };
  for (const e of document.querySelectorAll(clickable)) consider(e);
  // Sites built on a canvas or with bare divs: the innermost element that shows a pointer cursor.
  for (const e of document.body.querySelectorAll('div, span, p, li, h1, h2, h3')) {
    if (e.closest(clickable) || e.children.length > 3) continue;
    const text = label(e);
    // Prompts like "hold to explore" and "click anywhere" are often plain text with no pointer cursor.
    if (getComputedStyle(e).cursor !== 'pointer' && !HOLD.test(text) && !ANYWHERE.test(text)) continue;
    if ([...e.children].some((c) => label(c) === text)) continue;
    consider(e);
  }
  if (!found.length) return null;
  const starts = found.filter((f) => !f.sound);
  const sounds = found.filter((f) => f.sound);
  let pick = null;
  if (sounds.length) pick = sounds.filter((f) => QUIET.test(f.text))[0] || (sounds.length === 1 && !starts.length ? sounds[0] : null);
  if (!pick && starts.length === 1) pick = starts[0];
  if (!pick && starts.length > 1) pick = starts.filter((f) => QUIET.test(f.text))[0] || null;
  if (!pick) return null;
  const { how, el, text, x, y, hold } = pick;
  return { how, el, text, x, y, hold };
};

// True while the page still looks like a start screen with nothing to press yet: a shown overlay over
// at least 90% of the window that takes clicks and holds little text, or a page that cannot scroll and
// says little. shoot.mjs keeps looking for the control while this holds. Self-contained.
export const gatePending = () => {
  if (!document.body) return false;
  const root = document.scrollingElement || document.documentElement;
  const text = (document.body.innerText || '').trim();
  if (root.scrollHeight <= innerHeight + 4 && text.length <= 600) return true;
  for (const e of document.body.querySelectorAll('*')) {
    const cs = getComputedStyle(e);
    if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05 || cs.pointerEvents === 'none') continue;
    const r = e.getBoundingClientRect();
    if (r.left > 0 || r.top > 0 || r.right < innerWidth || r.bottom < innerHeight) continue;
    const t = (e.innerText || '').trim();
    if (t.length > 0 && t.length <= 600) return true;
  }
  return false;
};

// A screen only a person may answer, which the capture leaves alone: returns 'an age gate' when the
// page says little and asks for the visitor's age or date of birth, else null. Self-contained.
export const wallScan = () => {
  if (!document.body) return null;
  const AGE = /legal (?:drinking )?age|of legal|years? (?:of age|old)|(?:over|above|at least) (?:18|19|20|21)|\b(?:18|21)\s?\+|date of birth|birth ?(?:day|date)|are you (?:18|21)/i;
  const seen = [];
  for (const e of document.body.querySelectorAll('*')) {
    const cs = getComputedStyle(e);
    if ((cs.position !== 'fixed' && cs.position !== 'absolute') || cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) continue;
    const r = e.getBoundingClientRect();
    if (r.left > 0 || r.top > 0 || r.right < innerWidth || r.bottom < innerHeight) continue;
    seen.push((e.innerText || '').trim());
  }
  const root = document.scrollingElement || document.documentElement;
  if (root.scrollHeight <= innerHeight + 4) seen.push((document.body.innerText || '').trim());
  return seen.some((t) => t.length > 0 && t.length <= 600 && AGE.test(t)) ? 'an age gate' : null;
};
