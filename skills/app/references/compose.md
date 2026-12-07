# Jetpack Compose

How the `app` skill builds an Android app in Compose with Material 3. Rules are in `guidelines.md`.

## Project

- A new app: Android Studio's Empty Activity template (Compose, Kotlin), with the Compose BOM that brings
  Material 3 1.5.0 or later for the Expressive components [R11].
- Generate the theme: `node <direct>/scripts/tokens.mjs design/tokens.json --out
  app/src/main/java/<pkg>/theme --targets kotlin --package <pkg>.theme`. Put the font files in
  `res/font/` under the names `tokens.json` lists in `$extensions.showpiece.android.fonts`.
- Wrap the app in `MaterialTheme(colorScheme = if (isSystemInDarkTheme()) Tokens.DarkScheme else
  Tokens.LightScheme)`, and call `enableEdgeToEdge()` in the activity.

## Screens

- Start from `templates/Screen.kt`: a sealed `Load` state, `Scaffold` with a top app bar, a state per
  branch inside `AnimatedContent`, and previews in light and dark.
- Text: `style = Tokens.Type.body` and friends, all in sp, so they follow the font scale to 200% [R6].
  Never size text from dp.
- Colors: `MaterialTheme.colorScheme.*` (mapped from the tokens) so components and custom drawing agree.
- Navigation: Navigation Compose with type-safe routes; predictive back works when you use the system
  back handling [R6, A1].

## Motion

- `Tokens.Motion.settle()` and `snap()` are `SpringSpec`s for `animate*AsState`, `animateContentSize` and
  shared element transitions; `Tokens.Motion.out` and `inOut` are easings for `tween`.
- Compose follows the system's Remove animations setting [A3]. For a signature that would lose its meaning,
  read `Settings.Global.ANIMATOR_DURATION_SCALE` and show the calm version yourself.

## Accessibility

- `IconButton` icons get a `contentDescription`; decorative icons get `null`.
- A custom clickable gets `role = Role.Button` and an `onClickLabel`, and at least 48 dp
  (`Modifier.minimumInteractiveComponentSize()` or padding).
- Check with TalkBack and at font scale 2.0 (`shoot-app.mjs` shoots it).
