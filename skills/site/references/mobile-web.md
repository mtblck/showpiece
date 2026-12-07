# Mobile web

Most web traffic worldwide comes from phones (StatCounter, November 2026: 60.9% mobile, 37.52%
desktop; see `direct/references/research.md` [R3]). Build the phone version as a design, at the
same time as desktop, not as a pass at the end. `layout.md` "Mobile composition" has the layout
rules; this file adds what a phone browser changes.

## Viewport and the toolbar

- `<meta name="viewport" content="width=device-width, initial-scale=1">`. Never
  `user-scalable=no` or `maximum-scale`: people must be able to zoom (WCAG 1.4.4). The audit
  fails it.
- Full-screen blocks use `100svh` (the screen with the toolbar showing, so nothing is cut) or
  `100dvh` (follows the toolbar, so it can jump while scrolling; use it for fixed overlays, not
  for content that sets the page's height). A bare `100vh` is taller than the visible area while
  the toolbar shows. The audit warns on full-screen `100vh` rules without an svh or dvh line after
  them.
- Pinned and sticky stages use `svh` heights (`patterns.md` "Sticky stage").

## Notches and the home indicator

- To draw edge to edge, add `viewport-fit=cover` and pad every fixed or edge-touching element
  with `env(safe-area-inset-top|right|bottom|left)`, usually through `max()`:
  `padding-bottom: max(var(--space-m), env(safe-area-inset-bottom))`. The audit warns on
  `viewport-fit=cover` with no safe-area insets in the CSS.
- Fixed bottom bars and floating buttons sit above the home indicator, not on it.
- `<meta name="theme-color">` from the ground color (and a dark one with
  `media="(prefers-color-scheme: dark)"` when the site has both modes) colors the browser bar.

## Touch

- Nothing depends on hover. Guard hover styles with `@media (hover: hover) and (pointer: fine)`
  so a tap doesn't leave a sticky hover state, and give every hover-only reveal a visible or tap
  equivalent.
- The signature moment's touch version is in the concept card ("Signature on touch"). Build that
  one, don't hide the desktop one on phones.
- Tap targets: 24 by 24 px minimum (WCAG 2.5.8), 44 px for primary actions, with space between
  neighbors.
- Taps answer within 200 ms (`mobile.vitals.inpMs` in `shoot.mjs`): keep work out of tap
  handlers, defer anything heavy to the next frame, and never run a full-page animation on the
  main thread in response to a tap.
- Don't fight native scrolling. The engine's Lenis leaves touch scrolling to the browser
  (`syncTouch` is off by default); keep it that way so momentum and rubber-banding stay native.
- `touch-action` on draggable canvases only, so pinch zoom still works everywhere else.

## Sizes to test

| Size | What | Shots |
|---|---|---|
| 360 x 800 | a common Android width | `s-*` |
| 390 x 844, throttled | a mid-range iPhone-sized phone on slow 4G at 4x CPU | `m-*` |
| 844 x 390 | the same phone held sideways: the headline must still show on the first screen | `l-*` |

## Installable (only when the brief is app-like)

A web manifest (`name`, `short_name`, `start_url`, `display: standalone`, `theme_color`,
`background_color`, 192 and 512 px icons and a maskable icon) and an `apple-touch-icon`. Skip it
for portfolios and launch pages; it adds an install prompt nobody asked for.

## Copy

Words fit the device: "tap", not "click" or "hover", on touch; no "scroll down" over a page that
also runs on a keyboard.
