// Which pages of a site to look at: the link rules shoot.mjs and audit.mjs share. No dependencies.
// A start URL with a path (https://site.com/docs/) keeps the crawl under that path, because other
// pages of the origin can be another site. When nothing is linked under the path (a start URL that
// is one page of a site, such as /about), the crawl covers the whole origin.
const FILE = /\.(?!html?$)[a-z0-9]{2,5}$/i; // a link to a file, not a page

// A fetch that gives up: one link that never answers must not hold the whole run.
export async function fetchPage(u, ms = 15000) {
  const r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(ms) });
  return { status: r.status, ok: r.ok, type: r.headers.get('content-type') || '', body: Buffer.from(await r.arrayBuffer()), url: r.url };
}

// The folder a start URL stands for: "/docs", "/docs/" and "/docs/index.html" are all "/docs/".
export const folderOf = (start) => {
  const p = new URL(start).pathname.replace(/[^/]*\.[a-z0-9]{2,5}$/i, '');
  return p.endsWith('/') ? p : `${p}/`;
};
export const under = (href, folder) => { const p = new URL(href).pathname; return p.startsWith(folder) || `${p}/` === folder; };

// hrefs as written, resolved against the page they are on: this origin's pages, without # and ?.
export const pageLinks = (hrefs, pageUrl) => {
  const origin = new URL(pageUrl).origin;
  const out = new Set();
  for (const h of hrefs) {
    if (!h || h.startsWith('#')) continue;
    let u;
    try { u = new URL(h.replace(/&amp;/g, '&'), pageUrl); } catch { continue; }
    u.hash = ''; u.search = '';
    if (u.origin === origin && !FILE.test(u.pathname)) out.add(u.href);
  }
  return [...out];
};
export const sameOrigin = (a, b) => new URL(a).origin === new URL(b).origin;
export const htmlHrefs = (html) => [...html.matchAll(/<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)].map((m) => m[1] ?? m[2] ?? m[3]);

// The folder to stay in, from the links on the start page.
export const scopeFor = (start, links, wholeOrigin = false) => {
  const folder = folderOf(start);
  if (wholeOrigin || folder === '/') return '/';
  const self = (l) => folderOf(l) === folder;
  return links.some((l) => under(l, folder) && !self(l)) ? folder : '/';
};

// One representative URL per page type: home, each top-level page, one item per collection
// (/work/a and /work/b are both "work-item"), plus a missing URL for the 404.
// render(url) returns the hrefs of the page once its scripts have run. It is asked for the start page,
// whose menu is often drawn by script, and for any other page whose HTML holds no links.
export async function pickPages(start, max, { wholeOrigin = false, render = null, timeout = 15000 } = {}) {
  const home = new URL(start).href;
  const linksOn = async (u) => {
    let hrefs = [];
    let html = false;
    let at = u; // a redirect to /docs/ changes what its relative links mean
    try {
      const r = await fetchPage(u, timeout);
      if (r.type && !r.type.includes('html')) return [];
      if (r.ok) { html = true; at = sameOrigin(r.url, u) ? r.url : u; hrefs = htmlHrefs(r.body.toString('utf8')); }
    } catch {}
    if (render && (u === home || (html && !pageLinks(hrefs, at).length))) hrefs = hrefs.concat(await render(u).catch(() => []));
    return pageLinks(hrefs, at);
  };
  const types = new Map([['home', home]]);
  const first = max > 1 ? await linksOn(home) : [];
  const scope = scopeFor(home, first, wholeOrigin);
  const base = scope.split('/').filter(Boolean).length;
  const seen = new Set([home]);
  const queue = [];
  const take = (links) => {
    for (const href of links) {
      if (seen.has(href) || !under(href, scope)) continue;
      seen.add(href);
      const segs = new URL(href).pathname.split('/').filter(Boolean).slice(base);
      if (!segs.length) continue;
      const type = segs.length === 1 ? segs[0] : `${segs[0]}-item`;
      if (!types.has(type) && types.size < max) types.set(type, href);
      queue.push(href);
    }
  };
  take(first);
  for (let fetched = 1; queue.length && fetched < 30 && types.size < max; fetched++) take(await linksOn(queue.shift()));
  types.set('404', new URL(`${scope}__shoot-missing-page-${Date.now()}`, home).href);
  return [...types].map(([name, href]) => ({ name: name.replace(/[^a-z0-9-]/gi, '_'), url: href }));
}
