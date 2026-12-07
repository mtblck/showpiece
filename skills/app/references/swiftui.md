# SwiftUI

How the `app` skill builds an iOS app in SwiftUI. Rules are in `guidelines.md`; this is the wiring.

## Project

- A new app: Xcode's App template, SwiftUI, Swift 6, with the iOS deployment target the person needs (the
  generated springs use `Spring(duration:bounce:)`, iOS 17 or later [R7]).
- Generate the theme into the app target: `node <direct>/scripts/tokens.mjs design/tokens.json --out
  <App>/Theme --targets swift`. Add the font files to the target and list them under `UIAppFonts` in
  Info.plist (the generated file's comment says the same).
- One folder per feature: `Features/<Name>/<Name>View.swift`, its model and its sample data.

## Screens

- Start from `templates/Screen.swift`: a `Load` state enum, a view per state, `NavigationStack`, a toolbar
  action with an accessibility label, previews for loaded, empty and error.
- Text: `.textStyle(Tokens.TextStyles.body)` and friends, which scale with Dynamic Type through
  `relativeTo`. Numbers that should grow with text (icon sizes, row padding) use `@ScaledMetric` [A2].
- Colors: `Tokens.Colors.*`, which carry light and dark values. System materials and tints come free with
  standard components.
- Lists, forms, sheets, menus, `ContentUnavailableView`: use the system ones, styled with tokens.

## Motion

- `withAnimation(Tokens.Motion.settle)` for state a finger moved; `.transition` and
  `matchedGeometryEffect` for the signature.
- Read `@Environment(\.accessibilityReduceMotion)` in every view that animates, and give the reduced case a
  short ease with no travel (the template's `select` shows the pattern).

## Accessibility

- Buttons, not tap gestures. Icon-only buttons get `.accessibilityLabel`.
- Group a row's text with `.accessibilityElement(children: .combine)` when it reads as one thing.
- Check with the Accessibility Inspector and at the largest Dynamic Type size (`shoot-app.mjs` shoots it).
