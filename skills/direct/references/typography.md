# Typography

The font library and pairings below are adapted from /awwwards in juliobsz/skills (MIT, see
NOTICE), which checked each one downloadable from Fontshare or Google Fonts in 2026. The
platform sections are new.

## Choose roles, then voices

Decide the roles first: **display** (the voice that makes the image), **text** (reading and UI),
and at most one **accent** (a serif italic, a mono for data, a hand for annotations). One family
can do all three; two is normal. Choose the voice from the concept, not from habit.

## Licenses

Fontshare fonts use the Fontshare license (ITF Free Font License) and Google Fonts use the SIL
Open Font License or Apache 2.0. Before bundling a font into an iOS or Android app, read its
license file and confirm it allows embedding in apps; write the license in `DESIGN.md` next to
the family. If the person has licensed files (Neue Montreal, Suisse, GT, ABC Dinamo), use those
and check that their license covers apps as well as the web.

## Library

### Neo-grotesk / grotesk (the workhorse of winners)
| Font | Source | Character |
|---|---|---|
| Switzer | fontshare `switzer` | neutral Swiss, closest free to Neue Montreal/Suisse; Noho (SOTD) |
| General Sans | fontshare `general-sans` | slightly geometric, friendly-precise |
| Satoshi | fontshare `satoshi` | modernist geometric-grotesk, very popular (use with intent) |
| Supreme | fontshare `supreme` | tall x-height, sharp, tech-leaning |
| Synonym | fontshare `synonym` | quirky grotesk with character in a, g |
| Inter Tight | google `Inter Tight` | display-tight Inter cut; neutral to the point of anonymity |
| Instrument Sans | google `Instrument Sans` | condensed-ish, editorial-tech; has width axis |
| Schibsted Grotesk | google `Schibsted Grotesk` | newspaper grotesk, warm and solid |
| Host Grotesk | google `Host Grotesk` | clean, slightly humanist |
| Hanken Grotesk | google `Hanken Grotesk` | light geometric grotesk |
| Mona Sans / Hubot Sans | google | variable width + weight (Lando Norris SOTY uses Mona Sans) |
| Geist | google `Geist` | Vercel's grotesk; developer-coded |
| Familjen Grotesk | google | Scandinavian, idiosyncratic g and y |

### Display with attitude
| Font | Source | Use |
|---|---|---|
| Clash Display / Clash Grotesk | fontshare | bold contemporary display |
| Cabinet Grotesk | fontshare | chunky, characterful headlines |
| Panchang | fontshare `panchang` | ultra-wide, architectural |
| Tanker | fontshare `tanker` | condensed heavy poster |
| Melodrama | fontshare `melodrama` | high-contrast condensed display |
| Bricolage Grotesque | google | expressive optical-size grotesk |
| Big Shoulders Display | google | condensed industrial, many weights |
| Anton / Six Caps | google | ultra-condensed poster (use huge) |
| Unbounded | google | wide rounded techno |
| Syne | google | wide, quirky, art-school |
| Funnel Display | google | modern display grotesk with character |
| Archivo | google | variable width 62 to 125: one family from condensed to expanded |

### Serif (editorial, luxury, culture: needs a reason)
| Font | Source | Use |
|---|---|---|
| Zodiak | fontshare `zodiak` | sharp contemporary serif, great italics |
| Gambetta | fontshare `gambetta` | classical, refined text and display |
| Erode | fontshare `erode` | soft contemporary serif |
| Sentient | fontshare `sentient` | literary, calm |
| Boska | fontshare `boska` | high-contrast display serif with drama |
| Gambarino | fontshare `gambarino` | single-weight display serif with flair |
| Newsreader | google | optical sizes, editorial text |
| Gloock | google | heavy high-contrast display |
| Young Serif | google | warm old-style display |
| Bodoni Moda | google | fashion contrast (optical sizes) |
| Libre Caslon Display | google | bookish elegance |
| Hedvig Letters Serif | google | contemporary, slightly odd, memorable |
| Italiana | google | thin fashion caps |
Avoid as reflex: Fraunces, Instrument Serif, Playfair (overused by generators).

### Mono and accents
| Font | Source | Use |
|---|---|---|
| JetBrains Mono, DM Mono, IBM Plex Mono, Geist Mono | google | data, code, timecode |
| Fragment Mono, Martian Mono, Space Mono | google | characterful mono |
| Azeret Mono | fontshare `azeret-mono` | precise geometric mono |
| Caveat, Nothing You Could Do, Reenie Beanie | google | handwritten annotations (Maria Vasilyeva's scribbles) |
| Pinyon Script, Mrs Saint Delafield | google | formal script accent (LxL Creative "Real people.") |

## Pairings that work

- Switzer (all) + Zodiak italic (one voice for pull quotes, case-study titles).
- Archivo expanded 800 (display) + Archivo 400 normal width (text): one family, two personalities.
- Big Shoulders Display (display, uppercase, huge) + Host Grotesk (text).
- Supreme (all) + Martian Mono (meta, timecode).
- Bodoni Moda (display, optical size large) + Instrument Sans (text and UI).
- Panchang (wordmark, short headings) + General Sans (text).
- Any grotesk + a handwritten accent used ONLY for annotations that carry real information.

## Pairings that work

- Switzer for everything, with Zodiak italic for pull quotes and titles.
- Archivo expanded 800 for display and Archivo 400 at normal width for text: one family, two voices.
- Big Shoulders Display, uppercase and huge, with Host Grotesk for text.
- Supreme with Martian Mono for meta and numbers.
- Bodoni Moda at large optical sizes with Instrument Sans for text and UI.
- Any grotesk with a handwritten accent used only for annotations that carry real information.

## On each platform

### Web

- Fluid sizes from a 360 px phone to a 1440 px desktop: `tokens.mjs` writes `clamp()` from the
  token's `fontSize` (phone) and `webMax` (desktop).
- Display tracking grows more negative with size; leading 0.85 to 1.0 for display, 1.45 to 1.6
  for body. Check descenders aren't clipped under masks.
- Self-host fonts, preload the display weight, and use `font-display: swap`.
- Tabular figures for counters and times; real quotes, apostrophes and non-breaking spaces
  between numbers and units.

### iOS

- Add the font files to the app target and list them under `UIAppFonts` in Info.plist. The
  family name in the tokens must match the installed family name.
- `Tokens.TextStyles.*` uses `Font.custom(_:size:relativeTo:)`, so every style scales with
  Dynamic Type from the text style named in `showpiece.textStyle`. Test at the largest
  accessibility size; long titles should wrap, not truncate.
- SF Pro is a fine choice for UI text when the brand voice lives in the display family: it is
  what the system uses and it handles every size well.

### Android

- Put the font files in `res/font/` (lowercase names, underscores) and list them per weight
  under `showpiece.android.fonts` in the tokens, so `Tokens.Fonts.*` loads them.
- Sizes are in sp, so the system font scale applies, up to 200%. Test at 200%.
- Roboto Flex or the system font is a fine choice for UI text when the brand voice lives in the
  display family.

### React Native and Expo

- Load the files with `expo-font` and use the family names in `tokens.ts`.
- Leave `allowFontScaling` on; cap growth with `maxFontSizeMultiplier` only on display type that
  would overflow, never on body text.
