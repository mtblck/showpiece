---
name: media
description: Make the pictures around a site or app - a site's hero and section loops, captured from the running site or drawn as animated explainer scenes in the project's art direction; the social preview; and App Store and Google Play screenshots, feature graphic, icon and app preview at the stores' exact specs, checked before upload. Use when a site needs loops, video, a hero still or an OG image, or an app needs store screenshots or a preview.
argument-hint: "[review | plan | make | store] [section, screen or URL] (default: plan, then make)"
---

# Media

The pictures that sell the work: loops and stills for the site, the social card, and the store page. Two
ways to make a loop, one renderer, and a checker for the stores:

- **Capture**: the site runs on localhost, and `capture.mjs` plays a shot list in Chromium and records it,
  with a drawn cursor and click rings. Native screens come from the Simulator or an emulator.
- **Explainer**: for what happens out of sight, Claude draws it as a small HTML scene with CSS animation in
  the project's art direction, and `render.mjs` steps it frame by frame: every frame lands on its exact time.
- **Store**: `render.mjs --preset` renders a caption scene around a real screenshot at the store's exact
  size, `conform.mjs` turns a screen recording into an App Store app preview, and `check-store.mjs` checks
  the whole `store/` folder against both stores' specs.

Adapted from mtblck/front-door's media skill (MIT), which made README media. Files next to this one:

- `references/guidelines.md`: the rules. Read it first, every time.
- `references/research.md`: skip it when making media. The stores' specs, WCAG on moving content, and what was measured.
- `templates/scene.html`: the starting point for an explainer scene.
- `templates/store-screen.html`: the starting point for a store screenshot.
- `templates/shots.json`: the starting point for a shot list.
- `scripts/render.mjs`: `node <skill>/scripts/render.mjs <scene.html> [--out x.gif] [--seconds N] [--fps 25] [--scale 2] [--mp4] [--poster S]`,
  or `--still [--at S]` for one PNG, or `--preset <name>` for a store or OG size (`scripts/presets.mjs` lists them).
- `scripts/capture.mjs`: `node <skill>/scripts/capture.mjs <shots.json> [--url URL] [--only name] [--variant name] [--mp4] [--check]`
- `scripts/conform.mjs`: `node <skill>/scripts/conform.mjs <recording> [--out x.mp4] [--start S] [--seconds N] [--pad '#000000']`
- `scripts/check-store.mjs`: `node <skill>/scripts/check-store.mjs [store dir] [--json]`. Zero dependencies.
- `scripts/shots.mjs`: the shot-list format `capture.mjs` checks against. Zero dependencies.

`render.mjs` and `capture.mjs` need Playwright's Chromium and FFmpeg; `conform.mjs` needs FFmpeg. On a
machine without them, say what to install (the scripts print it) and stop.

## Modes

- **review**: judge what's there (guidelines section 1a): list the site's claims or the store page's
  screenshots and the picture that shows each, open every image, and report what to add, replace or animate,
  ranked by what a visitor sees first. For a store folder, run `check-store.mjs` too. Change nothing.
- **plan**: the list in words, for the person to approve before anything is made (step 2).
- **make** (default, after the plan): make everything in the plan and put it in the site.
- **store**: the store set for an app: screenshots per size, the Play graphics, and a preview if wanted.

## Rules

- **Real, not staged.** Every word, number and result on screen comes from the product or a real run.
  Store screenshots show the app in use (Apple 2.3.3); app previews are screen captures of the app only
  (2.3.4). Drawn stand-ins for shapes are fine in explainers; invented output, users, reviews or numbers are not.
- **No secrets on screen.** Test data and test accounts only. Turn on `"redact": ["email", "token"]` and
  `mask` anything else private by selector, then still check every frame you'll ship before it goes in a commit.
- **No secrets in files.** Passwords go in environment variables (`"env"` on a `type` or `fill` step), never
  in `shots.json`. A storage state or cookie file is a live session: keep it out of git, and never commit
  `capture-report.md` or `*.failed.png`.
- **The art direction rules.** Colors, fonts, radii and motion come from `DESIGN.md` and the generated tokens.
  If there's no `DESIGN.md`, run the `direct` skill first or ask for the brand.
- **Keep the source.** Each scene and shot list sits in `media/` (or beside its store graphic), so it can be
  rendered again when the product changes.
- **Uploading is the person's.** Claude never signs in to App Store Connect, the Play Console or YouTube;
  it hands over the folder, the checker's report and what goes where.

## Steps

1. **Gather.** Read `DESIGN.md` (concept, motion, signature), the tokens, the site's sections or the app's
   screens, and what pictures exist. List the claims that are actions or changes.
2. **Plan, and show it.** For each picture: one sentence on what a visitor should see, the path (capture,
   explainer or store, guidelines section 2), and the frames that matter (start, action, result). For a
   store set, the screenshot order and captions. Get a yes before making anything bigger than one loop.
3. **Capture** (a site). Start it; seed test data. Copy `templates/shots.json` to `media/shots.json`, write a
   shot per claim, record a `phone` variant for what mobile visitors see, and run `capture.mjs --check`, then
   `capture.mjs --mp4`. Behind a login, add `login` steps with the password from an environment variable.
   Wait on what each step needs (`until`, `gone`, `idle`) rather than a long `wait`. Failures are listed in
   `capture-report.md` with a screenshot: read it, fix the selector or setup, re-run with `--only`.
4. **Draw** (out of sight). Copy `templates/scene.html` to `media/<claim>.html`, put the fonts in
   `media/fonts/` with their license, build the scene (guidelines section 5), render with `--mp4 --poster`,
   and look at the first, result and last frames. Give each scene its own layout and background.
5. **Put them in the site.** `<video autoplay muted loop playsinline poster>` with a pause control and no
   autoplay under reduced motion (guidelines section 3); a label that says what happens. Re-run the jury's
   `shoot.mjs` and `audit.mjs` on the page, since video changes its weight and its motion.
6. **Store** (an app). Take real screens from the Simulator or emulator with test data; copy
   `templates/store-screen.html` beside each output in `store/`, set its scene size and caption, and render
   each size with `--preset`. Make the Play feature graphic (a scene at 512x250, `--preset play-feature`)
   and icon. For a preview, record 15 to 30 s of the app and run `conform.mjs`.
7. **Check.** `check-store.mjs store` (fix every error and warning), and open every still and loop. Read
   every word on screen against the product.
8. **Deliver**: the PR, a contact sheet or the files in the reply with each file's size and length, and for
   a store set the checker's report and what the person uploads where.

## Related skills

- `direct` (this plugin) writes the `DESIGN.md` and tokens the pictures follow.
- `site` (this plugin) builds the site the loops go in; its `og.mjs` shoots the built hero for the social card.
- `jury` (this plugin) scores the page with the media in it.
