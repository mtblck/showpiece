# Showpiece

**Design direction for a website and its iOS and Android apps, from one idea and one set of tokens.**

Showpiece is a Claude Code plugin. Give it a one-line brief and it writes three concepts from different
territories, scores them, picks one, and turns it into a design system: palette, type, grid, motion, and a
signature moment designed for both a pointer and a thumb. The system lands in `DESIGN.md` and one design-tokens
file, which generates themes for CSS, SwiftUI, Jetpack Compose and React Native.

> Status: early. Version 0.1 has the `direct` skill. Building the site and the apps, scoring them blind, and
> making their explainer graphics come next (see [What's next](#whats-next)).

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
each platform, and a genericness test) and `design/tokens.json`. Then:

```bash
node skills/direct/scripts/check-design.mjs .          # missing decisions, contrast, sizes
node skills/direct/scripts/tokens.mjs design/tokens.json --out src/styles --targets css
node skills/direct/scripts/tokens.mjs design/tokens.json --out ios/App/Theme --targets swift
node skills/direct/scripts/tokens.mjs design/tokens.json --out app/src/main/java/com/acme/theme --targets kotlin --package com.acme.theme
```

| Output | Holds |
|---|---|
| `tokens.css` | custom properties, dark mode, fluid `clamp()` type from 360 to 1440 px, springs as `linear()` |
| `Tokens.swift` | light and dark colors, text styles that scale with Dynamic Type, `.spring(duration:bounce:)` |
| `Tokens.kt` | Material 3 light and dark color schemes, `TextStyle` in sp, `spring()` specs |
| `tokens.ts` | colors for both modes, type, spacing and `withSpring` configs for React Native |

Both scripts need Node 18+ and nothing else.

## What's next

1. `site`: build the website, desktop and mobile web, with a motion engine and a browser QA loop.
2. `jury`: a blind critic that scores a site from screenshots and measurements alone.
3. `media`: explainer scenes and captured loops, OG images, and App Store and Play graphics.
4. `app`: build screens in SwiftUI, Compose or Expo, and a jury rubric for apps.

## Credits

The concept method, the defaults to avoid and the font library adapt [/awwwards and /jury](https://github.com/juliobsz/skills)
by juliobsz, under the MIT license (see [NOTICE](NOTICE)). The explainer renderer will come from
[front-door](https://github.com/mtblck/front-door).

## License

[MIT](LICENSE)
