# Showpiece

**Design direction for a website and its iOS and Android apps, from one idea and one set of tokens.**

Showpiece is a Claude Code plugin. Give it a one-line brief and it writes three concepts from different
territories, scores them, picks one, and turns it into a design system: palette, type, grid, motion, and a
signature moment designed for both a pointer and a thumb. The system lands in `DESIGN.md` and one design-tokens
file, which generates themes for CSS, SwiftUI, Jetpack Compose and React Native.

> Status: early. Version 0.2 has `direct`, `site`, `jury` and `media` for websites, and `app` as a preview:
> its native code, Simulator and emulator commands, motion recordings and scripted flows haven't been built
> or run on a device yet (see [What's next](#whats-next)).

## Install

```
/plugin marketplace add mtblck/showpiece
/plugin install showpiece@showpiece
```

Or try it from a clone: `claude --plugin-dir path/to/showpiece`.

## Use

```
/showpiece:direct a site and iPhone app for my bakery in Portland
/showpiece:direct redesign this app so it stops looking like a template
```

You get `DESIGN.md` (brief, assumptions, three scored concepts, the concept card, the system, what changes on
each platform, and a genericness test), grey-box wireframes of every section or screen in
`design/wireframes.html`, reviewed before any color is chosen, and `design/tokens.json`. Then:

```bash
node skills/direct/scripts/check-design.mjs .          # missing decisions and wireframes, contrast, sizes
node skills/direct/scripts/wireframes.mjs .            # wireframe screenshots at 1440 and 390 px (Playwright)
node skills/direct/scripts/tokens.mjs design/tokens.json --out src/styles --targets css
node skills/direct/scripts/tokens.mjs design/tokens.json --out ios/App/Theme --targets swift
node skills/direct/scripts/tokens.mjs design/tokens.json --out app/src/main/java/com/acme/theme --targets kotlin --package com.acme.theme
node skills/direct/scripts/extract.mjs https://current-site.com --out design/current --tokens design/current/tokens.json   # read a site's real system (Playwright)
node skills/direct/scripts/drift.mjs .shots/.style/style.json --tokens design/tokens.json   # where a build strays from the tokens
```

| Output | Holds |
|---|---|
| `tokens.css` | custom properties, dark mode, fluid `clamp()` type from 360 to 1440 px, springs as `linear()` |
| `Tokens.swift` | light and dark colors, text styles that scale with Dynamic Type, `.spring(duration:bounce:)` |
| `Tokens.kt` | Material 3 light and dark color schemes, `TextStyle` in sp, `spring()` specs |
| `tokens.ts` | colors for both modes, type, spacing and `withSpring` configs for React Native |

`check-design.mjs`, `tokens.mjs` and `drift.mjs` need Node 18+ and nothing else.

### Build and score the website

```
/showpiece:site build it
/showpiece:jury https://your-site.com
/showpiece:jury https://mine.com vs https://theirs.com
```

`site` builds from `DESIGN.md` on Next.js or Astro and checks itself in a real browser until a blind critic
scores every category 8 or higher. `jury` scores any site, yours or not, and writes
`.jury/<host>/scorecard.md` with the screenshots and reports behind every number. Both shoot each page on
desktop, a throttled phone, a 360 px phone, a phone held sideways and with reduced motion, and record the
intro, scroll and page transition as strips of timed frames. The card leads with two numbers: a jury
estimate, and a phone visitor score measured against Core Web Vitals and WCAG. They need Playwright, and
axe-core for the accessibility pass.

```bash
node skills/jury/scripts/shoot.mjs https://your-site.com --crawl --nav --out .shots   # or --quick for home and 404
node skills/jury/scripts/shoot.mjs https://your-site.com --pages home,work --out .shots   # after a fix
node skills/jury/scripts/diff.mjs .shots      # what got better or worse, and before | after images
```

### Loops, social cards and store graphics

```
/showpiece:media plan the loops for the homepage
/showpiece:media store screenshots for the iPhone and Play
```

`media` records the running site from a shot list, or draws what happens out of sight as an animated scene
in the project's art direction, and renders both to MP4 for the site (GIF where video can't play). For an
app it renders captioned screenshots at the App Store's and Google Play's exact sizes, turns a screen
recording into an App Store app preview, and checks the `store/` folder before you upload:

```bash
node skills/media/scripts/render.mjs store/app-store/iphone-6.3/01.html --preset app-store-iphone-6.3
node skills/media/scripts/conform.mjs recording.mov --out store/app-store/previews/tour.mp4
node skills/media/scripts/check-store.mjs store          # sizes, counts, alpha, length, audio
```

Rendering and capture need Playwright and FFmpeg; `conform.mjs` needs FFmpeg; the checker needs only Node.

### Build and score the app

```
/showpiece:app build the iPhone and Android app
/showpiece:jury the app on my Simulator
```

`app` builds the screens from `DESIGN.md` in SwiftUI (iOS only), Jetpack Compose (Android only) or Expo
(both), wired to the generated themes. `jury` shoots them on the Simulator or an emulator in light, dark,
the largest text size and with animations off, and scores them on an app rubric:

```bash
node skills/app/scripts/check-app.mjs path/to/app      # raw colors, text that won't scale, unlabeled controls
node skills/jury/scripts/shoot-app.mjs --ios com.acme.app --screens screens.json
node skills/jury/scripts/shoot-app.mjs --android com.acme.app --plan
```

Building and shooting need Xcode or the Android SDK on your Mac; the checker needs only Node.

## What's next

1. Build and run `app`'s templates and `shoot-app.mjs` (with `--motion` and `--flows`) on a Mac, then
   calibrate the app rubric on real apps.
2. Re-shoot and re-score the calibration sites that open on a start screen or a slow loader, now that
   `shoot.mjs` gets past them (`calibrate.mjs shoot --only <host>`, `calibrate.mjs critic`). Still out of
   reach: a start prompt painted inside a canvas, and sites the crawl sees as a single screen.

## Credits

`site` and `jury`, the motion engine, the QA scripts, the rubric and the calibration, and in `direct` the
concept method, the defaults to avoid and the font library, adapt [/awwwards and /jury](https://github.com/juliobsz/skills)
by juliobsz, under the MIT license (see [NOTICE](NOTICE)). `media`'s capture and explainer renderer come
from [front-door](https://github.com/mtblck/front-door).

## License

[MIT](LICENSE)
