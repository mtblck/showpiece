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
