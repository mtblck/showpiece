# Design direction guidelines

The rules for `direct`. Each rule names its evidence in `research.md` as [R1], [R2] and so on.
Sections 1 and 3 adapt /awwwards from juliobsz/skills (MIT, see NOTICE); sections 2 and 4 add
touch, native and tokens.

## 1. The concept

- **One idea from the subject's world**, found with the method in `concepts.md`. Winning sites
  are built around a point of view, and juries score Creativity separately from Design. [R1]
- **Know the field, then leave it on purpose.** Before the concepts, profile the site and read
  three to five sites in its business space (`precedents.md`). Keep what the field's visitors
  rely on, because Usability is 30% of the score [R1] and visitors expect a site to work like
  the others they use [R14]. Break at least one habit of the field's look, because Creativity
  is scored on originality [R1]. Never take a precedent's signature, palette or type pairing.
- **Choose from pictures.** Draw a hero and one quiet section for each of the three concepts and set
  them side by side before picking; the person picks, or a fresh critic that sees pairs in both
  orders. Seeing several options before refining one gave better and more varied work [R15].
  `frames.md` has the method.
- **One signature moment, executed perfectly, everything else quiet.** One unforgettable
  interaction beats ten competent effects. [R1] [R2]
- **The signature exists on touch.** On a phone, the signature is redesigned for a thumb (tap,
  drag, long press, tilt, scroll), never removed. Most web traffic worldwide comes from phones,
  and apps are touch only. [R3]
- **The concept reaches the edges.** Footer, 404, empty states, settings, error messages, the
  app icon and the splash screen carry it. A concept that lives only in the hero is a style.
- **Structure before style.** Wireframe every section or screen in grey boxes, with real
  headlines, at 1440 and 390 px, and review them before choosing color and type. Each names its
  layout family and its carrier; on a web page, no family repeats and every section has a phone
  composition. Low-fidelity layouts find most of the problems a finished build would [R13], and
  a section that carries nothing in grey won't be rescued by color. `wireframes.md` has the
  method and the review.

## 2. The system

### Palette

- Name 4 to 6 colors by role: `ground`, `ink`, `muted`, `line`, `accent`, `onAccent`. Add a
  role only when the concept needs one. Roles survive a redesign; hex values don't.
- Derive the colors from the concept's world and write where each comes from.
- **Contrast is measured, in every mode:** ink and muted on ground at 4.5:1 or more, text on
  the accent at 4.5:1, the accent against ground at 3:1 where it marks a control or focus. [R4]
- **Modes.** A website may commit to one theme; award sites often do. [R2] Apps follow the
  system setting unless the concept forbids it, because iOS and Android users choose a mode
  for the whole phone [R5] [R6]. If you ship both, design both: every role has a dark value.

### Type

- Roles first (display, text, optional accent), then families. Two families is the norm; a
  third only when it's small and functional (a mono for data). [R2]
- Body text is 16 px or more on the web, with 1.45 to 1.6 leading and 45 to 70 characters per
  line. [R2] [R4]
- In apps, text sizes follow the person's setting: every style tracks an iOS text style through
  Dynamic Type, and Compose sizes are in sp so Android's font scale applies, up to 200%. A
  layout that breaks at the largest size is a bug, not a limit. [R5] [R6]
- Display type is an active design element: negative tracking that grows with size, tight
  leading, optical alignment. [R2]
- Use the font library in `typography.md` or the person's licensed files. Check the license
  allows embedding in an app before you bundle a web font into iOS or Android.

### Grid, rhythm and shape

- Web: columns, gutter and outer margin at 390 px and 1440 px, and a section rhythm that varies
  (not one padding everywhere). [R2]
- Native: one screen margin, a content width cap on tablets, and the platform's list rhythm.
- **One radius rule** for the whole product, written in one line.
- Tap targets: 24 by 24 CSS px at least on the web, 44 by 44 pt on iOS, 48 by 48 dp on
  Android. [R4] [R5] [R6]

### Motion

- A **motion verb** from the concept decides how things move ("settle like paper", "snap like a
  shutter"). One family of curves; big things move slower than small things. [R2]
- On the web, curves are cubic Béziers or `linear()` easings. On iOS and Android, motion is
  spring-based: SwiftUI's default animation and Compose's default animation spec are both
  springs. Write springs as duration and bounce; `tokens.mjs` turns them
  into each platform's form. [R7] [R8]
- **Idle state:** say what keeps moving at rest, or write "still, on purpose".
- **Reduced motion is designed:** every moving thing has a calm replacement. Respect
  `prefers-reduced-motion`, iOS Reduce Motion and Android's Remove animations. [R4] [R5] [R6]
- **Haptics (native):** name the moments that get feedback (a detent, a success, an error), and
  keep them rare. [R5]

## 3. Defaults to avoid

Unless the concept demands one, and `DESIGN.md` says why. These are what generated designs
reach for first. [R2]

1. Warm cream ground with a high-contrast serif and a terracotta accent.
2. Near-black with one acid green or vermilion as the whole identity.
3. Identical rounded cards with the same soft shadow; three equal feature cards.
4. Purple-to-blue gradient glow, glassmorphism on everything, a centered hero over a blob.
5. Inter, Fraunces, Instrument Serif or Playfair as the reflex choice.
6. A tracked uppercase eyebrow over every heading, "→" after every link, decorative 01/02/03
   when the content isn't a sequence.
7. In apps: a custom tab bar or back button that replaces the system one for looks alone, or
   brand color painted over the system's bars and materials. [R5] [R6]

## 4. Platforms

### Desktop web

- The four corners, index lists and loaders are fine when they carry real information. [R2]
- The native cursor stays; a follower may add to it, never replace it. [R2]

### Mobile web

- Compose for 360 and 390 px and design the landscape case; don't squeeze the desktop grid.
- Size full-screen heroes with `svh`, `dvh` or `lvh`, not `vh`, so the browser's toolbars don't
  cut them, and keep content inside `env(safe-area-inset-*)`. [R9]
- Copy fits the device: never "hover" or "click" on touch.

### iOS

- Use the system's navigation (tab bar, navigation stack, sheets) and its controls. Built with
  the current SDK, they take the system's material and behavior; the brand goes inside them,
  not over them. [R5] [R10]
- Every text style tracks Dynamic Type through `relativeTo`; test at the largest accessibility
  size.
- The signature uses the platform's gestures and transitions, and the edge-swipe back gesture
  always works.

### Android

- Use Material 3 components and its navigation (navigation bar, rail, top app bar) themed from
  the tokens. The Expressive components and theming are stable in Compose Material 3 1.5. [R6]
  [R11]
- Support predictive back and edge-to-edge drawing. [R6]
- Test at 200% font scale and with a dynamic color scheme turned off and on; decide in
  `DESIGN.md` whether the brand keeps its palette or follows the wallpaper.

### One codebase for both (Expo / React Native)

- Same rules as each native platform: platform navigation on each, sizes in points that scale
  with the system font, springs for motion. Where the platforms differ (back, tab bar,
  haptics), follow each one rather than averaging them.

## 5. Tokens

- One `design/tokens.json` in the DTCG 2025.10 format, plus the `showpiece` extensions in
  `tokens.md`. [R12]
- Generated files are never edited by hand. Change the tokens and run `tokens.mjs` again, with
  the command written in `DESIGN.md`.

## 6. Check

`check-design.mjs` fails on: a missing section or concept-card field, no touch signature when a
phone is in scope, missing wireframes or a Carries row without one, a wireframe with no family or
carrier, a web section with no phone composition, a layout family repeated on one page, a
missing color role, AA contrast failures in any mode, half-designed dark mode, body text under
16 px, broken aliases, and leftover placeholders. It warns on no Precedents section, fewer than
three precedents, no Keep or Break line, a Brief with no Field or Compared with, fewer than three concepts, fewer than three
style frames or two that share a layout rule or signature, a
wireframed section missing from the Carries map, an empty genericness test, platforms named but not described, reflex fonts with
no reason, iOS styles with no Dynamic Type style, Android families with no font files, and no
springs when apps are in scope.
