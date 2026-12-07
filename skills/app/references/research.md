# App research

Evidence behind `guidelines.md` and `check-app.mjs`. Platform facts shared with `direct` (Apple's text and
target sizes, Android's 48 dp and 200% font scale, SwiftUI and Compose springs, Liquid Glass, Material 3
Expressive) are in `../../direct/references/research.md` as R5 to R11, and aren't repeated here.

## [A1] Android core app quality (read 2026-12-07)

https://developer.android.com/docs/quality-guidelines/core-app-quality, read through a fetch tool, so the
wording is as relayed; the page was cut off before its test section.

- Touch_Target_Size: "Touch targets are at least 48 dp."
- Visual_Contrast: 3:1 for large text and graphics, 4.5:1 for small text.
- Content_Description: "Describe each UI element, except for `TextView`, using `contentDescription`."
- Theme_Support: content supports "both light and dark themes".
- Line_Length: text limited to "45-75 characters (including spaces)".
- Back_Button_Nav and Back_Gesture_Nav: standard back navigation, no custom on-screen back prompts.
- State_Preservation: state kept when the app leaves the foreground.
- Display_State_Parity and Fullscreen_Display: the same features in every orientation and fold state, and no
  letterboxing.

## [A2] SwiftUI: Dynamic Type and Reduce Motion (read 2026-12-07)

From Apple's documentation, read as Markdown (`<url>.md`):

- `Font.custom(_:size:)` "scales with the body text style"; `custom(_:size:relativeTo:)` "scales relative to
  the given textStyle". `Font.system(size:weight:design:)` documents no scaling, so `check-app.mjs` treats it
  as fixed and asks for a text style. That reading is ours, not Apple's wording.
- `ScaledMetric` scales a number (a padding, an icon size) with Dynamic Type, optionally `relativeTo` a text
  style.
- `accessibilityReduceMotion`: "If this property's value is true, UI should avoid large animations,
  especially those that simulate the third dimension." SwiftUI exposes the setting; it doesn't change
  animations for you, which is why the checker asks each animating file to read it.

## [A3] Compose and "Remove animations" (secondhand)

Android's Remove animations setting sets the animator duration scale to 0, and Compose's animation APIs
follow that scale "from version 1.2.0" (Eeva-Jonna Panula, "Android animations and reduced motion",
https://dev.to/eevajonnapanula/android-animations-and-reduced-motion-2em2, read 2026-12-07). The Android
docs weren't found saying this directly; confirm on a device with `shoot-app.mjs`'s no-animations pass.
Apps read the setting through `Settings.Global.ANIMATOR_DURATION_SCALE` (0 means removed).

## [A4] React Native and Reanimated (read 2026-12-07)

- Reanimated: every animation defaults to `ReduceMotion.System`, so with the system setting on, `withSpring`
  and `withTiming` jump to the target, entering and layout animations jump to their end state, and exiting
  ones are skipped. `useReducedMotion` reads the setting.
  https://docs.swmansion.com/react-native-reanimated/docs/guides/accessibility
- React Native's own `Animated` has no such default; `AccessibilityInfo.isReduceMotionEnabled()` reads the
  setting (React Native docs; reactnative.dev wasn't fetched from the sandbox).
- Expo SDK 58, released October 15, 2026, moves to React Native 0.88; Expo Router's native tabs and toolbars
  are stable; `expo-glass-effect` reports Liquid Glass available in apps built with the iOS 27 SDK; `@expo/ui`
  wraps Jetpack Compose Material 3 1.5.0-beta01. https://expo.dev/changelog/sdk-58

## [A5] Simulator and emulator commands (not fetched)

`shoot-app.mjs` uses `xcrun simctl` (`ui … appearance`, `ui … content_size`, `status_bar … override`,
`launch`, `openurl`, `io … screenshot`) and `adb` (`settings put system font_scale`, `settings put global
animator_duration_scale`, `cmd uimode night`, the System UI demo mode broadcast, `am start`, `exec-out
screencap -p`). These come from the tools' own help text, which can't be run in the cloud sandbox (no Xcode,
no Android SDK), and developer.android.com's adb page was cut off before these commands. The first real run
on a Mac is the check; fix the script if a command has changed.

## [A6] What app juries reward (read 2026-12-07)

The Apple Design Awards (https://developer.apple.com/design/awards/, 2026 winners) judge six categories:

- Delight and Fun: "memorable, engaging, and satisfying experiences".
- Inclusivity: "a great experience for all by reflecting a variety of backgrounds, abilities, and
  languages"; the 2026 app winner is cited for VoiceOver, Dynamic Type, Increased Contrast and Differentiate
  Without Color.
- Innovation: "a novel use of Apple technologies that sets them apart in their genre".
- Interaction: "intuitive interfaces and effortless controls that are perfectly tailored to their
  platform".
- Social Impact: "improve lives in a meaningful way".
- Visuals and Graphics: "stunning imagery, skillfully drawn interfaces, and high-quality animations with a
  distinctive and cohesive theme".

Google publishes no equivalent rubric for its Play awards that the sandbox could find; the Android half of
the rubric rests on the core app quality guidelines [A1] and Material 3 [R6, R11 in `direct`].
