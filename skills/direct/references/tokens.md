# Tokens

One file, `design/tokens.json`, in the Design Tokens Format Module 2025.10 [R12], is the source
for every platform. `templates/tokens.json` is a complete starting point. `tokens.mjs` reads it
and writes:

| Target | File | What it holds |
|---|---|---|
| `css` | `tokens.css` | Custom properties on `:root`, a dark block under `prefers-color-scheme` and `[data-theme="dark"]`, fluid `clamp()` type, springs as `linear()` easings with their duration |
| `swift` | `Tokens.swift` | `Tokens.Colors` (light and dark resolve with the system appearance), `Tokens.TextStyles` with Dynamic Type, `Tokens.Spacing`, `Tokens.Radius`, `Tokens.Motion` (`.timingCurve` and `.spring(duration:bounce:)`, iOS 17+), and a `.textStyle(_:)` view modifier |
| `kotlin` | `Tokens.kt` | `Tokens.Colors` and `Tokens.DarkColors`, Material 3 `LightScheme` and `DarkScheme`, `Tokens.Fonts`, `Tokens.Type` (`TextStyle` in sp), `Tokens.Spacing` and `Tokens.Radius` in dp, `Tokens.Motion` (`CubicBezierEasing`, `spring()`) |
| `ts` | `tokens.ts` | `colors.light` and `colors.dark`, `fonts`, `type`, `spacing`, `radius`, and `motion` with durations, Bézier points and `withSpring` configs |

```bash
node <skill>/scripts/tokens.mjs design/tokens.json --out src/styles --targets css
node <skill>/scripts/tokens.mjs design/tokens.json --out ios/App/Theme --targets swift
node <skill>/scripts/tokens.mjs design/tokens.json --out android/app/src/main/java/com/acme/app/theme --targets kotlin --package com.acme.app.theme
node <skill>/scripts/tokens.mjs design/tokens.json --out src/theme --targets ts
```

## Groups and roles

A token's group decides what it becomes: `$type` `color`, `fontFamily`, `typography`,
`cubicBezier` and `duration` map directly; a `dimension` under `radius` is a corner radius and
any other dimension is spacing. Group words (`color`, `type`, `motion`, `spring` and so on) are
dropped from generated names, so `motion.spring.snap` becomes `--spring-snap`,
`Tokens.Motion.snap` and `Tokens.Motion.snap<T>()`.

Colors use these role names, and Compose maps them onto Material 3:

| Role | Use | Material 3 |
|---|---|---|
| `ground` | page and screen background | `background`, `surface` |
| `ink` | text and icons | `onBackground`, `onSurface` |
| `muted` | secondary text | `onSurfaceVariant` |
| `line` | hairlines and dividers | `outline`, `outlineVariant` |
| `accent` | the one brand color for actions | `primary` |
| `onAccent` | text on accent fills | `onPrimary` |
| `surface` (optional) | raised areas | `surfaceVariant` |

Material roles the tokens don't set keep Material's defaults for the scheme.

## `showpiece` extensions

All under `$extensions.showpiece` on a token, so other DTCG tools ignore them.

| Key | On | Meaning |
|---|---|---|
| `dark` | color | The value in dark mode: a color object, hex or alias |
| `webMax` | typography | Font size at a 1440 px viewport; `fontSize` is the size at 360 px and on native |
| `textStyle` | typography | The iOS text style it scales with: `largeTitle`, `title`, `title2`, `title3`, `headline`, `subheadline`, `body`, `callout`, `footnote`, `caption`, `caption2` |
| `android.fonts` | fontFamily | `[{ "res": "R.font.name_weight", "weight": 400 }, ...]` for Compose; without it Android uses the system font |
| `bounce` | duration | Makes the duration a spring: bounce from -1 to 1, as in SwiftUI |

## Rules

- Write `letterSpacing` in px at the token's `fontSize`; it becomes em on the web and in Compose,
  and points in SwiftUI, so it scales with the size.
- `lineHeight` is a multiplier.
- Every color that has a `dark` value needs its partners to have one too; `check-design.mjs`
  fails half-designed dark modes.
- Generated files carry a header saying so. Edit the tokens and run the generator again.
- Font family names may use letters, digits, spaces and `_ . ' -`; Android font resources look like
  `R.font.name_weight`; `--package` is a Kotlin package name. The generator refuses anything else, because these
  values are written into source code. Two tokens that would get the same generated name are refused too.

## Reading tokens off a live site

`extract.mjs` opens a page (a URL, an HTML file, or a build folder it serves on 127.0.0.1) at
1440 px, at 390 px and at 1440 px in dark mode, scrolls it once so lazy content loads, and
writes `style.json`, `style.md` and full-page screenshots. It reads what the browser computed:
every text style with its share of the text, colors by share of the painted area, borders,
radii (pills found by shape), shadows, transition durations and curves, `:root` custom
properties, the content width and the page's sections. `--pages` pools more paths on the same
site.

`--tokens <new file>` also drafts a tokens file in these roles, for a redesign or for a change
to a site that has no `DESIGN.md`:

- `ground` is the background with the most area, `ink` the text color with the most
  characters, `muted` the next neutral text color, `accent` the most-used saturated color,
  `onAccent` whichever of ground, ink, white or black has the most contrast on it, `line` the
  most-used border color and `surface` a near-ground panel color. Dark values come from the
  dark-mode read when the page changes there.
- `display`, `title`, `body` and `label` are the largest text, the most-used size between
  them, the most-used body size and the most-used smaller size. `fontSize` is extended back to
  360 px through the 1440 and 390 px sizes of the same element, and `webMax` is the 1440 px
  size, so `tokens.mjs` writes the clamp() the site already uses.
- Spacing is the most-used paddings and gaps, radii the most-used corners, motion the
  most-used durations and cubic-bezier curves.

Every role is a guess from share of the page, and the file says so in its `$description`.
Check each value against the screenshots before anything builds from it. The draft never
replaces an existing file. Font names that `next/font` rewrote (`__Inter_d65c78`) come back as
the family's name.

## Checking a build against the tokens

`drift.mjs` reads a `style.json` that `extract.mjs` took from the build and compares it with
`design/tokens.json`:

| Finding | Level |
|---|---|
| A font family no font token names, setting 5% or more of the text | error (warn from 1%) |
| Text sizes on no type role, covering 15% or more of the text | error; each size over 0.5% is a warn. A role's size at a width is the clamp() `tokens.mjs` writes, within 4% or 1 px |
| A color more than 18 apart (RGB distance, 0 to 255 per channel) from every token, covering 5% or more of the text or the painted area | error (warn from 1%). Translucent tokens also count as their mix over the ground |
| A weight no role at that size uses | warn |
| Corners, durations or curves that aren't tokens, on two or more elements, and the browser's default `ease` | warn. A spring counts at its settle time, which is how it runs on the web |
| Dark values in the tokens that the page never shows under `prefers-color-scheme: dark`, or a dark page with no dark tokens | warn |

A font or color off the system is reported once, at the first width it shows up. Images,
video and canvas aren't read: drift is about the system, and the screenshots are for the rest.

