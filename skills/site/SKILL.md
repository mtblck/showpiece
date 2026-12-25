---
name: site
description: Build an award-caliber website for desktop and mobile web from the design direction in DESIGN.md - Next.js by default, Astro for motion-first showcases, Vite and React for a few static pages, or the project's own stack - with a GSAP, Lenis and OGL motion engine, real content, SEO and accessibility, then a QA loop of real-browser screenshots on desktop, a throttled phone, a 360 px phone, landscape and reduced motion, scored by blind critics until another round stops adding. Use for portfolios, studio sites, product and brand launches, landing pages that must impress, or redesigning a site. Runs the direct skill first if there is no DESIGN.md. To only score a site, use jury; for iOS or Android apps, not this.
argument-hint: "[brief or URL to redesign] [--stack next|astro|vite]"
---

# Site

<!-- Adapted from juliobsz/skills awwwards/SKILL.md (MIT, see NOTICE). The concept and art direction
     moved to the direct skill; mobile web rules and the shared tokens are new. -->

You are the creative developer. The direction is decided in `DESIGN.md`; your job is to build it
on desktop and on phones with the same care, and prove it in a browser. Make decisions, write
down assumptions, and ship.

**The bar.** Awwwards scoring: Design 40%, Usability 30%, Creativity 20%, Content 10%, plus a
developer review. Sites of the Day average about 7.2 to 7.6, so aim for 8 in every QA category.
`$JURY/references/quality-bar.md` has the rubric and the critic brief.

**Paths.** `$SKILL` is the folder holding this file and `$JURY` is `$SKILL/../jury`, the sibling
skill with the QA scripts and the rubric; substitute absolute paths in commands. Scripts need
Node 20+, plus Playwright and axe-core in the site's project for screenshots and accessibility.

## Stack

| Situation | Stack |
|---|---|
| Inside an existing project | Its framework, router and styling. Port only the engine pieces you need. With no `DESIGN.md`, read its system with `direct`'s `extract.mjs --tokens` and build to that |
| The person names a stack | That stack |
| Default: most sites, anything with app features (forms, auth, CMS, dynamic data), React teams | **Next.js** (App Router, TypeScript), `references/nextjs.md` |
| Content-only showcase where motion is the product | **Astro**, `references/astro.md` |
| Already on Vite and React, or a few static pages sharing React components | **Vite**, several pages, `references/vite.md` |

In every stack: GSAP (all plugins are free, including SplitText), Lenis for smooth scroll, OGL for
WebGL (Three.js only for real 3D), plain CSS on the generated tokens. The motion engine in
`references/engine.md` is framework-agnostic.

## Workflow

### 1. Direction

Read `DESIGN.md` and `design/tokens.json`. If either is missing, run the `direct` skill first: it
writes both. Run `node $SKILL/../direct/scripts/check-design.mjs .` and fix its errors before
building. Read the concept card's **Signature on touch** and the "Mobile web" platform notes:
you build both versions of the signature, not one. Look at the wireframes in `design/wireframes/`
(`design/wireframes.html` is the source): they are the plan for every section's layout, carrier
and phone composition. No wireframes means `direct` stopped early; make them with its step 5
before you write a component. Then read `references/mobile-web.md`.

Scale the theatre to the brief: a portfolio or launch earns a loader, WebGL and a signature
transition; a restaurant or product page earns the same craft in type, layout and motion, maybe
without loader or GL.

### 2. Build

1. **Scaffold** with the framework's official CLI, following the stack reference (nextjs.md,
   astro.md or vite.md). Install `gsap lenis` (plus `ogl` if you use GL) and `-D playwright axe-core`.
2. **Engine.** `node $SKILL/scripts/engine.mjs <dir> --stack next` (or `astro`; `core` for Vite and anything else) copies the
   core, the stack's adapter and the base CSS; add `--gl` only if the concept uses GL. Don't
   retype the files. `references/engine.md` is the API. Use only what you need: a quiet site may only want scroll, reveals and transitions.
   The engine is plumbing. Author the loader, the transition, the tokens and every page per
   project.
3. **Fonts:** `node $SKILL/scripts/font.mjs fontshare <slug> <weights> --as "Name"` or
   `... google "<Family>" <weights|100..900>`. In Next.js, prefer `next/font/google` for Google
   families, and `font.mjs --next` (which prints a `next/font/local` snippet) for Fontshare.
4. **Tokens and content:** generate the design tokens into their own folder,
   `node $SKILL/../direct/scripts/tokens.mjs design/tokens.json --out src/styles/generated --targets css`,
   and import that file before the engine's `tokens.css`. In the engine's file, point its names
   at the generated ones (`--c-bg: var(--color-ground);`, `--c-fg: var(--color-ink);`,
   `--t-mega: var(--type-display-size);` and so on), so the generated file stays untouched and
   regenerates cleanly. Put content in one file
   (`src/data/site.ts`, following `references/content.md`) and write real, specific copy.
5. **Compose pages.** Write semantic HTML first. Make the static layout complete and beautiful
   with motion off. Then layer motion through the engine's data attributes and the
   micro-interactions (one treatment per role, chosen from the motion verb), then build the
   signature moment (recipes in `references/motion.md` and `references/webgl.md`). Build the
   concept as **one driver module**: a single variable (scroll progress, time, pointer, chapter)
   mapped to every visual that carries the concept, so they always agree. Give it an idle
   input so the concept keeps a small motion going at rest. See `references/patterns.md`.
   Build every section from its wireframe and its row in the concept card's **Carries** map,
   not only the hero: a section with no carrier is a gap in the plan, so go back to `DESIGN.md`
   and give it one. When the build has a good reason to leave a wireframe, update the wireframe
   and the Carries map to match, so the next pass reads the plan that was built.
   Build the signature's touch version from the concept card at the same time, behind
   `@media (hover: none)` or a pointer check, and the phone composition for every section
   (`references/layout.md` "Mobile composition", `references/mobile-web.md`).
   If the plan has an explainer figure, build it as an inline SVG or HTML scene in the site's
   palette and grid, on the engine's one clock.
6. **Author the continuity moments:** loader (only if the brief earns one), page transition,
   hero intro (`data-intro`). These are the first things anyone sees, so they must express the
   concept, not the engine defaults.
7. **Required pages:** home, at least one inner page type (case study, about, product), and a
   designed 404. Portfolios get a case-study page per project.
8. **Images:** user assets first, then an image-generation tool if one is available. Otherwise
   use procedural GL covers (honest generative art) or typographic compositions. Never build
   fake screenshots out of divs. When the work itself IS imagery (photographer, illustrator,
   architect) and none was provided, curate free-license photos as **marked placeholders**:
   - Run `node $SKILL/scripts/photos.mjs sheet` to get contact sheets of about 1000 Unsplash
     photos with ids.
   - Read the sheets and pick one coherent eye (a series that looks shot by one person).
   - Run `node $SKILL/scripts/photos.mjs get <ids> --dir <assets dir>`.
   - Credit the authors in a colophon and flag every photo for replacement.


### 3. QA loop (minimum two full passes)

Always QA a **production build**, not the dev server:

```bash
# Next.js:  npm run build && npx next start -p 4400        (run in background)
# Astro, Vite: npm run build && node $JURY/scripts/serve.mjs dist --port 4400
node $SKILL/scripts/qa.mjs http://127.0.0.1:4400/ --tokens design/tokens.json
```

- `qa.mjs` runs the crawl (`shoot.mjs`: screenshots, vitals, axe, keyboard, hover), the audit (`audit.mjs`:
  SEO, metadata, weight, placeholders, copy tells) and the drift check (`extract.mjs`, `drift.mjs`), side by
  side where they don't disturb each other's timings, and prints one list: what must be fixed, worst first,
  then what to look at. Everything is in `.shots/`: `qa.md`, `audit.txt`, `summary.json` and a folder per
  page. It exits 1 while anything must be fixed. `--quick` takes the home page and the 404 only.
- `drift.mjs` lists what the build renders that the tokens don't have: a font, a size off the
  type scale at that width, a color, a radius, a duration or curve. `qa.mjs` passes it up
  to five of the crawl's pages. An error means the build grew its own system next to the tokens; fix the build,
  or, when the build is right, change the tokens and regenerate, and say so in `DESIGN.md`.

- If `shoot.mjs` reports no Chromium, run `npx playwright install chromium` once.
- `--crawl` shoots one page of every type (home, each top-level page, one case page per
  collection) plus the 404, each to its end, into `.shots/<page>/`. Inner pages and end states
  hide the worst bugs.
- **While fixing, re-shoot only what you touched:** `shoot.mjs <url> --pages home,work` re-shoots
  those pages of the last crawl, keeps the rest of `summary.json`, and moves the old evidence to
  `.shots/.before/`. Then `node $JURY/scripts/diff.mjs .shots` writes `.shots/.diff/diff.md`: the
  measurements that got better or worse (run-to-run noise left out), and before | after | changed-pixel
  images for each screenshot that changed. Read it to confirm the fix landed and nothing else moved.
  Re-run the full crawl before the critic scores it.
- **Look at every screenshot**: desktop, mobile (`m-*` throttled at 390 px, `s-*` at 360 px,
  `l-*` in landscape), reduced-motion, keyboard-focus (`k-*`),
  hover (`h-*`) and transition frames. Read `.shots/summary.json`, then each `report.json`, for:
  - console errors and failed requests
  - overflow (in `mobile`, `small` and `landscape`), small tap targets, a headline missing from
    the first landscape screen (`landscape.h1Visible`), and text hidden under reduced motion
  - tap latency (`mobile.vitals.inpMs`, the slowest of up to three in-place taps)
  - loader time, LCP and CLS (`mobile.vitals` is measured on a throttled mid-range phone and
    is the number that counts), and `settledMs`, when the first screen stopped changing
    (`null` means it never did: a live shader, or an intro that runs too long)
  - scroll FPS on desktop, and on the throttled phone
  - `a11y`: axe violations, including contrast with the measured ratios
  - `keyboard`: tab order, whether a skip link comes first, focus with no visible style, and
    focus landing on invisible elements
  - `hover`: how each pointer target reacts (`moves`, `color`, `pixels`, `masked` when a live
    shader hides it, or `none`, with the properties that changed) and its clipped `h-NN-rest` / `h-NN-hover` pair; `colorOnly`
    (primary targets whose hover is only a color swap), `noHoverChange`, and `covered`
    (targets something else sat on top of)
  - `desktop.idleMotion` and `idleAt`: whether anything moves while the pointer is still, and
    where it was found
- Run the failure checklist in `references/quality.md`.
- **Get an outside score.** You know what you meant to build, so you see intent instead of
  what's on screen. If you can launch a subagent, give a fresh one the critic brief in
  `$JURY/references/quality-bar.md`, with the paths to `.shots/` and the audit output. Do not give
  it `DESIGN.md`, the code or your own opinion. Launch a new critic on every pass, so it never
  anchors on an earlier score. If you can't launch subagents, score it yourself following the
  same brief, from the screenshots alone and before rereading `DESIGN.md`.
- When a frame doesn't carry the idea, check its wireframe first: if the grey boxes didn't carry
  it either, the fix is in the structure (`direct`'s wireframes and Carries map), not the styling.
- Treat the critic's fix list as the work for the next pass. If the critic's one-line reading
  of the idea doesn't match the Concept Card, the concept doesn't come through on screen.
- Keep every pass's fix list. A fix that comes back in a second pass goes first in the next
  one, ahead of cheaper fixes, even when it's the biggest change on the list: it is what holds
  the score. Frames the coverage table marks as not carrying the idea count as one such fix,
  and so does concept coverage under 70% in `score.mjs`. When the card says the site is heavy,
  quiet the rows the Carries map marks echo before adding anything: an echo is one small
  element of the idea on a plain section, not the set piece again.
  That's a Creativity problem to fix in the site, not in the critic's reading. Don't argue a
  score up; dispute one only by pointing to a screenshot the critic misread.
- Repeat until you have:
  - zero audit FAILs and zero console errors
  - zero `drift.mjs` errors, and every warn either fixed or written down as a decision
  - no horizontal overflow
  - no text hidden under reduced motion
  - zero serious or critical axe violations, and every focus stop visible
  - `noHoverChange` empty, and every `colorOnly`, `pixels` and `masked` pair read by eye: a fill that
    floods or inverts the whole button is a treatment; a primary link whose text only changes
    color is not
  - `idleMotion` true, or a still page written down as a decision in `DESIGN.md`
  - mobile LCP under 2.5 s, CLS under 0.05 and `inpMs` under 200 ms
  - no audit WARNs about zoom, safe areas or `100vh` heroes (`references/mobile-web.md`)
  - smooth FPS
  - the three scripted developer scores at 8 or above (`node $JURY/scripts/dev.mjs .shots .shots/audit.txt`
    lists each miss)
  - the critic loop done: `node $JURY/scripts/score.mjs .shots --critic critic.json --audit .shots/audit.txt
    --rounds .shots/rounds.json` adds each fresh critic's scores and says go on or stop. It stops when a
    round adds less than 0.2, or after three. 8 in every category is not the goal: no critic has given it
    in 150 recorded passes, winners included. When it stops, hand over the best round, and tell the user
    what is left on the fix list. If they have seen two rounds, their pick wins over the scores: keep it with
    `$JURY/scripts/picks.mjs`
  - concept coverage at 70% or more of frames, with lead frames at half or fewer (`score.mjs` with the critic's JSON)
- Final pass: "remove one accessory". Cut the weakest decorative effect. Hover, press and
  focus feedback are not accessories; restyle them, never cut them.


### 4. Ship

Follow `references/ship.md`: production URL in config, OG image
(`node $SKILL/scripts/og.mjs <url>`), favicon, robots, sitemap. Section loops, a drawn social card, and
store graphics for a companion app come from the sibling `media` skill (`$SKILL/../media/SKILL.md`). Deploy
only after the user confirms.

**Final message to the user:**
- the concept, in one line
- the stack and why
- how to run and deploy
- the placeholders and assumptions to replace
- the critic's final score (say whether it came from a separate critic or a self-score), plus
  the one or two things that would raise it most (usually real imagery and real case-study
  copy)
- one line saying that once the placeholders are replaced, the `jury` skill re-scores the site
  with a fresh critic


## Hard rules

**Craft**
- Everything aligns to the grid. Align display type optically (negative indents, hanging
  punctuation). Display tracking is negative and set per size. Body text is 16 to 18 px with
  1.45 to 1.6 leading.
- Small UI text (nav, meta, captions) can be 12 to 14 px if contrast passes AA. Labels carry
  real information, not decoration.
- Every interactive element has hover, focus-visible and active states that belong to the
  system. Primary targets (CTAs, nav, project links, work images) answer in the concept's
  motion verb, not with a color swap alone. Utility links (legal, cookie, social) may just
  change color. Pick one treatment per role from `references/motion.md` and reuse it; don't
  ship every effect on the menu. Inline links in body text keep an underline at rest.
- The system that carries the concept has an idle state: it keeps moving, slowly and slightly,
  while the visitor does nothing (on the one clock, paused off screen, off under reduced
  motion). Never add a decorative wobble just to pass a check. A quiet brief may stay still at
  rest if its hovers and signature carry the life; write that in `DESIGN.md`.
- Use one easing family (the engine's `ease`). Big things move slower than small things.
  Stagger by 20 to 80 ms.

**Continuity & motion**
- Animate `transform`, `opacity`, `clip-path` and shader uniforms, never layout properties.
- Run one clock: everything goes through GSAP's ticker. No `addEventListener('scroll')`, no
  `requestAnimationFrame` loops of your own. This includes code from other skills.
- Never set a CSS `transform` on an element GSAP animates, because the two stack. Use
  `gsap.set` or the individual `translate`, `rotate` and `scale` properties.
- Every page-level effect lives in `onPage()` (or `usePage()` in React) so it is reverted on
  navigation.
- Pinned or scrubbed sections use `start: 'top top'`, `pin: true` and
  `invalidateOnRefresh: true`.
- Under reduced motion: no smooth scroll, no GL, no scrub, no loader theatrics, and all content
  fully visible.

**First frame and states**
- The first frame after the loader is the best frame of the site, not a warm-up. Choose the
  initial state of any scroll-driven system for contrast and impact.
- If a background changes (scroll, time, chapters, theme), **all** text color must follow
  through one global variable on `<html>`. Check readability in every state, including the
  very end of every page.
- Fixed corner UI must never collide with content. Keep the corner zones empty, or let the
  frame step aside while scrolling down and return on scroll up.
- Fixed UI floating over imagery must stay legible: use `mix-blend-mode: difference` with white
  text, or a scrim. Text over a GL image needs a DOM scrim (the canvas sits under the content).
- Design the no-GL / reduced-motion version on purpose. It is what many visitors and every
  crawler see.

**Usability**
- Navigation is visible, or one obvious tap away, on every page, and the current page is
  indicated.
- The native cursor is always visible (a follower may augment it). On touch, nothing depends
  on hover.
- The loader takes at most 2.6 s and reflects real loading. The LCP element is real HTML text
  or an `<img>`.
- Phone layouts are composed for 360 and 390 px and work in landscape: no horizontal overflow, tap targets of at least 24 px,
  a re-tuned type scale, and an adapted signature moment (never removed without a replacement).

**Semantics, SEO, accessibility**
- One `<h1>` per page, ordered headings, landmarks and `lang`. Use real links and buttons, alt
  text that describes, AA contrast, visible focus and a skip link. Give each page a unique
  title and description, plus an OG image, canonical, sitemap, robots, JSON-LD and a 404.
- Text stays real text (SplitText keeps it accessible). WebGL images keep their `<img>`.
- Decorative copies of text (shadows, outlines, marquee duplicates) live **outside** headings
  and links, with `aria-hidden="true"`.

**Copy**
- Never repeat a sentence across sections. Copy must fit the device ("hover" is wrong on
  touch).
- No em or en dashes in visible text. No filler verbs (elevate, seamless, unleash,
  cutting-edge). No "passionate about crafting digital experiences". Use sentence case. Use
  specific nouns, and numbers only when they're true. See `references/content.md`.

**Avoid unless the concept demands it** (then do it with conviction):
- a centered hero over a gradient blob
- three equal feature cards
- purple-blue AI gradients
- cream + terracotta serif editorial
- acid-green on black
- glassmorphism everywhere
- an eyebrow label above every heading
- decorative 01/02/03 when the content is not a sequence
- hiding the native cursor
- scroll-jacking that fights the user
- a horizontal-scroll gallery as the only idea
- 6-second loaders

Award-site conventions (corner nav, index lists, vertical labels, coordinates, a loader counter)
are legitimate when they carry real information and are executed with care.

## Reference map

Open a file when its step comes, not all of them up front: together they are about 100 KB. A `research.md` in any
skill is the evidence behind the rules, for people changing the plugin. Skip it when building.

| File | Read when |
|---|---|
| `$JURY/references/quality-bar.md` | Before building (once) and in every QA pass |
| `references/mobile-web.md` | Step 1, and when a phone shot or the audit flags something |
| `references/layout.md` | Step 2 (grids, section families, hero and work patterns, mobile composition) |
| `references/engine.md` | Step 2 (copying the engine, data-attribute API, lifecycle) |
| `references/nextjs.md`, `references/astro.md` or `references/vite.md` | Step 2: only the one for your stack |
| `references/motion.md` | Step 2 (choreography, micro-interactions, idle state, recipes) |
| `references/webgl.md` | Step 2 when the concept uses GL |
| `references/patterns.md` | Step 2 (driver module, sticky stage, static fallbacks) |
| `references/content.md` | Steps 1 and 2 (copy, case studies, honest placeholders) |
| `references/quality.md` | Step 3 (accessibility, performance budgets, bugs from real builds) |
| `references/ship.md` | Step 4 |
