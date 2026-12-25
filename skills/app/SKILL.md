---
name: app
description: Build an app's screens for iOS and Android from DESIGN.md and the generated tokens - SwiftUI for iOS only, Jetpack Compose for Android only, Expo when both - with designed loading, empty and error states, Dynamic Type and 200% font scale, Reduce Motion versions of every animation, and a source checker. Screens, not backends. Use when asked to build, design or restyle a native or Expo app's UI.
argument-hint: "[build | review] [screen or feature] (default: build)"
---

# App

> Preview: the templates and `shoot-app.mjs` (including `--motion` and `--flows`) haven't been compiled
> or run on a device yet. Say so
> when you use them, and report what fails.

The app half of Showpiece: the concept and system from `direct`, built as real screens on each platform, then
shot on a Simulator or emulator and scored by `jury`'s app rubric.

Files next to this one:

- `references/guidelines.md`: the rules. Read it first, every time.
- `references/swiftui.md`, `references/compose.md`, `references/expo.md`: the wiring for each stack. Open only yours, at step 2.
- `references/research.md`: skip it when building. The evidence (Apple and Android docs, Reanimated, Expo SDK 58, the Apple Design
  Awards).
- `templates/Screen.swift`, `templates/Screen.kt`, `templates/screen.tsx`: one screen per stack, wired to the
  generated tokens, with every state, a label on every control and a Reduce Motion version.
- `scripts/check-app.mjs`: `node <skill>/scripts/check-app.mjs <app dir> [--json]`. Zero dependencies.

The cloud sandbox has no Xcode, Android SDK or simulators. Write and check the code here; build and shoot it on
the person's Mac (through their linked computer or a Remote Control session), and say so when you can't.

## Modes

- **build** (default): from `DESIGN.md` to working screens (the steps below).
- **review**: run `check-app.mjs`, read the screens against `guidelines.md`, and if it builds, shoot it and
  score it with `jury`. Report a ranked fix list. Change nothing.

## Steps

1. **Direction.** Read `DESIGN.md` (no file: run `direct` first). Note the concept card's signature for
   touch, the per-platform section, and the screens the brief implies. Run `check-design.mjs`, and look at
   the screen wireframes in `design/wireframes/`: each screen's pattern and carrier is the plan.
2. **Stack.** Pick from guidelines section 2, or use the project's. Generate the theme with `tokens.mjs`
   for the stack (`--targets swift`, `kotlin --package …`, or `ts`) into the app, and wire fonts.
3. **Screen list, and show it.** Each screen: what it's for, its states, where it goes next, and its deep
   link, beside its wireframe. A screen with no wireframe gets one in `design/wireframes.html` first. Get a
   yes before building more than two.
4. **Build.** Copy the template for the stack per screen. Sample data in previews; stubs with real types
   for anything that would call a server. The signature moment first, with its Reduce Motion version.
5. **Check.** `check-app.mjs <app dir>`: fix every error, read every warning.
6. **Build and shoot** on the Mac: compile (guidelines section 7), then `shoot-app.mjs` from `jury` with a
   `screens.json` of deep links. Read every shot: light, dark, largest text, no animations. Fix what clips,
   overlaps or loses contrast.
7. **Score.** `jury` with the app rubric; fix the list and score again with a fresh critic, until a round adds less
   than 0.2 to the overall, three rounds are done, or the person stops.
8. **Store graphics** (if asked): the `media` skill's store mode, from the real screens.
9. **Deliver**: the PR, the shots, the jury's card, and what's stubbed for engineers.

## Rules

- Screens, not backends. Never ship real keys, endpoints or personal data in samples.
- Tokens, never literals; generated theme files are never edited by hand.
- Each platform's own navigation and controls; one concept and one system across both.
- Text scales, targets are big enough, every control is labeled, and Reduce Motion gets a calm version.

## Related skills

- `direct` writes the `DESIGN.md` and `tokens.json` the screens follow, and generates the themes.
- `jury` shoots the app (`shoot-app.mjs`) and scores it with `references/app-rubric.md`.
- `media` makes App Store and Play screenshots and the app preview from the built app.
