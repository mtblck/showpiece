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

## Phone visitor score

`scripts/score.mjs` turns each page's throttled phone pass into a 0 to 10 score. Each check scores 1
(good), 0.5 (needs improvement) or 0 (poor), weighted, and a check that wasn't measured is left out.
The weights are Showpiece's own: the wait for the main content counts most because it is the first
thing every visitor meets, then tap response.

| Check (weight) | Good / poor | Source |
|---|---|---|
| Largest Contentful Paint (3) | 2.5 s / over 4 s | Core Web Vitals thresholds, `LCPThresholds = [2500, 4000]` in GoogleChrome/web-vitals `src/onLCP.ts` |
| Tap response, `inpMs` (2) | 200 ms / over 500 ms | `INPThresholds = [200, 500]`, `src/onINP.ts` |
| Cumulative Layout Shift (1) | 0.1 / over 0.25 | `CLSThresholds = [0.1, 0.25]`, `src/onCLS.ts` |
| Scroll frame rate (1) | 50 fps / under 30 | Showpiece's own cut: phones draw at 60 fps or more, and the rubric already punishes 18 to 20 fps |
| No sideways scroll at 390, 360 px or landscape (1) | pass / fail | WCAG 2.2 1.4.10 Reflow: no two-way scrolling at 320 CSS px |
| Tap targets under 24 px (1) | none / any | WCAG 2.2 2.5.8 Target Size (Minimum). Only half a point is lost: `shoot.mjs` also counts inline links in sentences, which 2.5.8 exempts, and stops counting at 8 |
| Headline on the first landscape screen (1) | shown / not | Showpiece's own check (see "Phone sizes shot") |

The web-vitals thresholds were read from https://github.com/GoogleChrome/web-vitals/tree/main/src on
2026-12-07; they are the ones web.dev publishes, which the sandbox couldn't reach. The WCAG text was read
from the Understanding documents in https://github.com/w3c/wcag (`understanding/21/reflow.html`,
`understanding/22/target-size-minimum.html`) on 2026-12-07. These are lab measurements on one emulated
phone (4x CPU slowdown, slow 4G), not the 75th percentile of real visits the thresholds are written for,
so a site can pass in the field and miss here, or the other way around.

## Toolbar-safe heights and safe areas

The small, large and dynamic viewport units (`svh`, `lvh`, `dvh`) and `env(safe-area-inset-*)`:
see `direct/references/research.md` [R9].

## Apps

The app rubric's categories and quotes come from the Apple Design Awards page, and its floors from Apple's
and Android's guidelines; the sources and read dates are in `../../app/references/research.md` [A1, A5,
A6]. `shoot-app.mjs`'s simctl and adb commands haven't been run from the cloud sandbox [A5].

App motion and flows (added Dec 7 2026, not yet run on a device):

- Android `screenrecord`: records to the device, stops at `--time-limit` (default and maximum 180 s), and
  doesn't handle rotation during a recording. https://developer.android.com/tools/adb (read 2026-12-07).
  `shoot-app.mjs` stops it early with `pkill -INT` on the device, then pulls the file.
- Android `input tap | swipe | text | keyevent`: the shell's input tool; not on the adb page above, so the
  syntax is from the tool's own usage text, secondhand here.
- iOS has no tap command in `simctl`. idb does: `idb ui tap X Y`, `idb ui swipe X1 Y1 X2 Y2`, `idb ui text`,
  with `--udid` optional when one target is connected. https://fbidb.io/idb/commands (read 2026-12-07; it
  doesn't say whether coordinates are points or pixels; points is an assumption to check on the Mac).
- `simctl io <device> recordVideo` stops and writes the file on SIGINT: from `xcrun simctl io help`,
  which couldn't be run here; secondhand.
- Strips use FFmpeg's `scene` score (0 to 1 per frame) to pick frames where the screen changes, the same
  idea as the website strips' pixel difference. Checked on synthetic recordings in the sandbox.
