# App guidelines

Rules for building an app's screens from `DESIGN.md`, on SwiftUI, Jetpack Compose or Expo. Evidence in
`research.md` [A*] and in `direct`'s research [R*].

## 1. Scope: screens, not backends

- Build the screens, their states and the motion between them. Data comes from typed sample values in
  previews and from a small in-memory store the screens read; networking, auth, payments and persistence are
  stubs with the real types, for the person's engineers to fill in.
- Every screen has its loading, empty and error states designed, and a preview for each (light and dark).
- Sample data reads like the product: real-looking names, amounts and dates from the brief, never lorem
  ipsum, never a real person's details.

## 2. Pick the stack

| The app | Stack | Why |
| --- | --- | --- |
| iOS only | SwiftUI | Native controls pick up Liquid Glass and Dynamic Type for free [R5, R10] |
| Android only | Jetpack Compose with Material 3 | Material 3 Expressive components are stable in 1.5.0 [R11] |
| Both | Expo (React Native) | One codebase; Reanimated follows Reduce Motion by default [A4]; SDK 58 is current [A4] |

The person's existing project wins over this table. Don't add a second UI framework to an app that has one.

## 3. One system, two platforms

- **Tokens, never literals.** Colors, type, spacing, radii and motion come from the files `tokens.mjs`
  generates (`Tokens.swift`, `Tokens.kt`, `tokens.ts`). Generated files are never edited; change
  `tokens.json` and regenerate. `check-app.mjs` flags raw colors and type sizes.
- **The concept travels, the controls don't.** Keep the palette, type, imagery and the signature moment the
  same on both. Use each platform's own navigation, sheets, back behavior and controls: a tab bar and
  swipe-back on iOS, the system back gesture and predictive back on Android [R6, A1]. The `DESIGN.md`
  section on what changes per platform is the contract.
- **Standard components first.** System bars, lists, sheets and buttons on iOS pick up Liquid Glass
  automatically; don't put glass in the content layer [R10]. On Android, start from Material 3 components
  themed with the generated color schemes.

## 4. Type and layout

- Text styles scale with the system text size: Dynamic Type on iOS (text styles `relativeTo`, [A2]), sp on
  Android up to 200% [R6], `allowFontScaling` left on in React Native. Shoot the largest size
  (`shoot-app.mjs` does) and fix what clips: let rows grow, stack side-by-side items, wrap labels.
- Lines of body text stay between 45 and 75 characters on tablets and in landscape [A1].
- Respect safe areas and draw edge to edge; nothing important under the status bar, home indicator or
  gesture bar.

## 5. Touch and accessibility

- Targets at least 44 by 44 pt on iOS [R5] and 48 by 48 dp on Android [A1]; pad the hit area, not the icon.
- Every control has a role and a label: an icon button says what it does ("Close", "Add to cart"), a row
  says what opens. Decorative images are hidden from VoiceOver and TalkBack.
- Contrast 4.5:1 for text and 3:1 for large text and controls [R4, A1], in both modes. `check-design.mjs`
  checks the token pairs; check custom combinations by eye.
- A tap gesture on a plain view is invisible to VoiceOver and keyboards: use a button.

## 6. Motion

- Springs from the motion tokens for anything a finger moves; easing curves for things that happen on their
  own. Interruptible: a second tap mid-animation retargets, it doesn't queue.
- **Reduce Motion gets a calm version, not nothing.** Swap travel, scale and parallax for a short cross-fade,
  so the state change still reads. SwiftUI needs you to read `accessibilityReduceMotion` [A2]; Compose follows
  Remove animations on its own [A3]; Reanimated follows the setting by default, and `ReduceMotion.Never` is
  for motion that carries meaning [A4]. React Native's `Animated` needs a manual check [A4].
- The signature moment from the concept card gets built first and shot on a device, both ways.

## 7. Check

- `node <skill>/scripts/check-app.mjs <app dir>`: fix every error; read every warning (they're heuristics).
- Build it: Xcode or `xcodebuild` for SwiftUI, `./gradlew assembleDebug` for Compose, `npx expo run:ios` or
  `run:android` for Expo. The cloud sandbox has none of these; build on the person's Mac.
- Shoot it: `node <skill>/../jury/scripts/shoot-app.mjs --ios <bundle id>` or `--android <package>` with a
  `screens.json` of deep links, then score it with the app rubric in `jury`.
