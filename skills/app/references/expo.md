# Expo

How the `app` skill builds one app for iOS and Android with Expo (React Native). Rules are in
`guidelines.md`.

## Project

- A new app: `npx create-expo-app@latest`, on the current SDK (58 as of December 2026 [A4]), with Expo Router
  for navigation and `react-native-reanimated` for motion.
- Generate the theme: `node <direct>/scripts/tokens.mjs design/tokens.json --out theme --targets ts`, and
  load the fonts with `expo-font` under the family names `tokens.ts` lists.
- Expo Router's native tabs and toolbars use each platform's own bars [A4]; prefer them to a custom bar.

## Screens

- Start from `templates/screen.tsx`: a `Load` union, a branch per state, `FlatList` for rows, and
  `colors[scheme]` from `useColorScheme()` so dark mode follows the system.
- Text uses the `type` styles from `tokens.ts`; they scale with the system font size. Never set
  `allowFontScaling={false}`; cap with `maxFontSizeMultiplier` only where a layout truly can't grow, and not
  below 2.
- Platform differences go through `Platform.select` or `.ios.tsx` / `.android.tsx` files, following the
  `DESIGN.md` section on what changes per platform.

## Motion

- `withSpring(value, motion.spring.settle)` for gestures and state; `withTiming` with
  `Easing.bezier(...motion.easing.out)` for the rest.
- Reanimated follows Reduce Motion by default [A4]. Use `useReducedMotion()` to swap a travel for a fade,
  and keep `ReduceMotion.Never` for motion that carries meaning. React Native's `Animated` doesn't follow
  the setting; avoid it, or check `AccessibilityInfo.isReduceMotionEnabled()`.
- Liquid Glass on iOS: `expo-glass-effect`, checked with `isLiquidGlassAvailable` [A4], for bars and
  controls only [R10].

## Accessibility

- Every `Pressable` gets `accessibilityRole` and `accessibilityLabel` (and a hint if the result isn't
  obvious), `minHeight` and `minWidth` of 48, or `hitSlop` to reach it.
- Test with VoiceOver and TalkBack and at the largest text size (`shoot-app.mjs` shoots it on both).
