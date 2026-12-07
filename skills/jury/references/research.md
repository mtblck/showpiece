# Research behind the jury's mobile web evidence

The rubric, the critic brief and the calibration come from /jury in juliobsz/skills (MIT, see
NOTICE) and carry its sources: the Awwwards evaluation system (secondhand, verified by its author
in October 2026; see `direct/references/research.md` [R1]) and two calibration runs in
`calibration.md`. This file covers what Showpiece added.

## Phone sizes shot

StatCounter, mobile screen resolution, worldwide, November 2026: 414 x 896 12.29%, 360 x 800
9.19%, 384 x 832 6.61%, 390 x 844 5%, 393 x 873 3.91%, 360 x 780 3.03%.
https://gs.statcounter.com/screen-resolution-stats/mobile/worldwide (read 2026-12-07).
360 px is the narrowest width with a large share, so `s-*` shots run at 360 x 800; the throttled
`m-*` pass keeps 390 x 844, and landscape is that phone turned, 844 x 390.

## Zoom, targets and tap latency

- WCAG 2.2 1.4.4 Resize Text (AA): text can be resized to 200% without loss; a viewport that
  blocks pinch zoom fails it on phones. 2.5.8 Target Size (Minimum) (AA): 24 by 24 CSS px.
  https://www.w3.org/TR/WCAG22/ (not reachable from the sandbox on 2026-12-07; the published
  2.2 criteria).
- Interaction to Next Paint is a Core Web Vital, with "good" at 200 ms or less at the 75th
  percentile of real visits. https://web.dev/articles/inp (not reachable from the sandbox on
  2026-12-07). `shoot.mjs` measures a lab stand-in: the slowest of up to three in-place taps on
  the throttled phone, from the Event Timing API. Real-user INP can differ.

## Toolbar-safe heights and safe areas

The small, large and dynamic viewport units (`svh`, `lvh`, `dvh`) and `env(safe-area-inset-*)`:
see `direct/references/research.md` [R9].

## Apps

The app rubric's categories and quotes come from the Apple Design Awards page, and its floors from Apple's
and Android's guidelines; the sources and read dates are in `../../app/references/research.md` [A1, A5,
A6]. `shoot-app.mjs`'s simctl and adb commands haven't been run from the cloud sandbox [A5].
