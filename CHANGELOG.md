# Changelog

What changed in Showpiece, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and versions follow [Semantic Versioning](https://semver.org/). The version is `version` in
[`.claude-plugin/plugin.json`](.claude-plugin/plugin.json); installed copies only update when it changes.

A pull request that changes the plugin adds its lines under **Unreleased**. A release moves them under the new
version with the date and bumps `plugin.json` to match.

## [Unreleased]

### Added

- `direct` skill: turns a one-line brief into three scored concepts, a concept card with a signature for
  pointer and touch, and a palette, type, grid and motion system in `DESIGN.md`, for desktop web, mobile web,
  iOS and Android. (#1)
- `tokens.mjs` generates `tokens.css`, `Tokens.swift` (Dynamic Type, light and dark colors, SwiftUI springs),
  `Tokens.kt` (Material 3 color schemes, sp type, Compose springs) and `tokens.ts` (React Native) from one
  DTCG 2025.10 tokens file. Springs are written once as duration and bounce. (#1)
- `check-design.mjs` checks `DESIGN.md` and the tokens: missing decisions, no touch signature, color roles,
  WCAG AA contrast in every mode, half-designed dark mode, text sizes, Dynamic Type and Android font wiring,
  and reflex fonts with no reason. (#1)

[Unreleased]: https://github.com/mtblck/showpiece/commits/main
