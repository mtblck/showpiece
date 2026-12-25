# Vite and React, several pages

Use this when the project already runs on Vite and React, or the site is a handful of static pages that share
React components and needs no server. Each address is its own HTML file, so every page has its own title and
description without a router. For a new site with forms, a CMS or many pages, `nextjs.md` does more for you;
for motion over static content, `astro.md` ships far less JavaScript (React and the engine are about 125 KB
gzipped here).

The files below were built and opened in a browser on Vite 8.4, React 19.3 and Node 22, 2026-12-25. Sources:
https://vite.dev/guide/build#multi-page-app, https://vite.dev/config/shared-options and
https://react.dev/reference/react-dom/client/hydrateRoot, read the same day.

## Set up

```bash
npm create vite@latest <dir> -- --template react-ts
cd <dir> && npm i gsap lenis && npm i -D playwright axe-core
node $SKILL/scripts/engine.mjs . --stack core
```

```
index.html, about/index.html, work/<slug>/index.html, 404.html   one file per page: head, layers, #root
vite.config.ts            finds the pages
src/pages.tsx             data-page name → component
src/main.tsx              hydrates the page, starts the engine, plays the leave animation
src/entry-server.tsx      renders one page to HTML
scripts/prerender.mjs     writes that HTML into dist/
```

`package.json`: `"build": "vite build && vite build --ssr src/entry-server.tsx --outDir .ssr && node scripts/prerender.mjs"`.
Add `.ssr` to `.gitignore`.

## `vite.config.ts`

```ts
import { globSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Every index.html, two folders deep at most, and 404.html is a page. (globSync needs Node 22.)
const pages = globSync(['{index,404}.html', '!(dist|node_modules|public)/index.html', '!(dist|node_modules|public)/*/index.html'], { cwd: import.meta.dirname });

export default defineConfig(({ isSsrBuild }) => ({
  appType: 'mpa', // an unknown address is a 404, not the home page
  plugins: [react()],
  build: isSsrBuild ? {} : { rolldownOptions: { input: pages } },
}));
```

## A page: `about/index.html`

The head is written by hand, once per page, so titles, descriptions and link previews need no script.

```html
<!doctype html>
<html lang="en" data-page="about">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>About | Studio</title>
  <meta name="description" content="Who we are.">
  <link rel="canonical" href="https://example.com/about/">
  <meta property="og:title" content="About | Studio">
  <meta property="og:image" content="https://example.com/og.png">
  <link rel="icon" href="/favicon.svg">
  <script>document.documentElement.classList.add('js'); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('motion');</script>
  <link rel="stylesheet" href="/src/styles/tokens.css">
  <link rel="stylesheet" href="/src/styles/engine.css">
  <link rel="stylesheet" href="/src/styles/site.css">
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  <div id="curtain" aria-hidden="true"><div class="curtain__panel"></div></div>
  <div id="root"><!--app--></div>
  <script type="module" src="/src/main.tsx"></script>
</body>
</html>
```

`data-page` picks the component. The styles are linked here, not imported in `main.tsx`, so `vite dev` paints
them on the first frame too.

## `src/pages.tsx`

```tsx
import type { ComponentType } from 'react';
import { Home } from './pages/Home';
import { About } from './pages/About';
import { Missing } from './pages/Missing';

// The key is data-page on <html>.
export const pages: Record<string, ComponentType> = { home: Home, about: About, missing: Missing };
```

## `src/main.tsx`

```tsx
import { StrictMode, useEffect } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { boot, enter, leave } from './engine';
import { pages } from './pages';

const Page = pages[document.documentElement.dataset.page ?? 'missing'];
const root = document.getElementById('root')!;

// Boot after hydration: SplitText rewrites headings, and React must have matched them first.
function Site() {
  useEffect(() => { void boot(); }, []);
  return <Page />;
}
const app = <StrictMode><Site /></StrictMode>;
if (root.firstElementChild) hydrateRoot(root, app); else createRoot(root).render(app); // no HTML yet in dev

// Leave animation, then a normal page load.
document.addEventListener('click', async (e) => {
  const a = (e.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.target || a.hasAttribute('download') || a.origin !== location.origin || (a.pathname === location.pathname && a.hash)) return;
  e.preventDefault();
  await leave();
  location.href = a.href;
});
// Back and forward can restore the page as it was left, with the curtain down.
addEventListener('pageshow', (e) => { if (e.persisted) void enter({ scrollTop: false }); });
```

## `src/entry-server.tsx`

```tsx
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { pages } from './pages';

export function render(page: string) {
  const Page = pages[page];
  if (!Page) throw new Error(`no page called "${page}" in src/pages.tsx`);
  return renderToString(<StrictMode><Page /></StrictMode>);
}
```

## `scripts/prerender.mjs`

```js
// Writes each page's HTML into the file Vite built for it.
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { render } from '../.ssr/entry-server.js';

for (const file of globSync('dist/**/*.html')) {
  const html = readFileSync(file, 'utf8');
  const page = /<html[^>]*\sdata-page="([^"]+)"/.exec(html)?.[1];
  if (!page || !html.includes('<!--app-->')) throw new Error(`${file} has no data-page or no <!--app-->`);
  writeFileSync(file, html.replace('<!--app-->', () => render(page)));
}
```

Without this step the pages are empty until JavaScript runs: `audit.mjs` finds no links or headings, search
engines and link previews see a blank page, and LCP waits for React. A component must render the same thing on
the server and in the browser, so read `window`, the date or a media query in an effect.

## What differs from the other stacks

- **Navigation is a page load.** The leave animation covers the screen, then the next page loads and plays its
  own intro, so give the curtain the next page's ground color. Nothing persists between pages: no shared WebGL
  canvas, no audio that carries on. If the concept needs that, use Astro or Next.js.
- **The loader.** Show it on the first visit only. Add `#loader` to `index.html` alone, or have the head script
  hide it once `sessionStorage` says it has played.
- **Fonts.** `font.mjs` writes the files; put them in `public/fonts/`, and preload the one the hero uses with
  `<link rel="preload" as="font" type="font/woff2" crossorigin>`.
- **Everything the frameworks add for you** is by hand: canonical, `og:image` as an absolute address,
  `sitemap.xml`, `robots.txt` and JSON-LD (`ship.md`). Keep a list of the pages in one place and check the
  sitemap against it.
- **Images.** Vite doesn't resize them. Export the widths you need and write `srcset`, `width` and `height`.
- **The host** has to serve `/about/` from `about/index.html` and answer unknown addresses with `404.html` and
  status 404. Turn off any "single-page app" fallback.

## QA

`npm run build && node $JURY/scripts/serve.mjs dist --port 4400`, then `qa.mjs` as usual. A hydration mismatch
shows up there as a console error.
