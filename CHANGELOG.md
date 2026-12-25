# Changelog

What changed in Showpiece, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and versions follow [Semantic Versioning](https://semver.org/). The version is `version` in
[`.claude-plugin/plugin.json`](.claude-plugin/plugin.json); installed copies only update when it changes.

A pull request that changes the plugin adds its lines under **Unreleased**. A release moves them under the new
version with the date and bumps `plugin.json` to match.

## [Unreleased]

## [0.4.1] - 2026-12-25

### Added

- `evals/anchors.mjs` tests judging a site next to four known sites against plain critic scores. On 50 sites it put
  a winner above another site 86% of the time, against 80%; the gain may still be luck, so the score card doesn't
  use it. (#81)

### Changed

- The critic is measured again with the current rubric on 54 sites, December 2026's Sites of the Day among them.
  It now runs 0.2 below real juries on recent winners, where the last run said 0.8. (#81)
- The score card no longer prints a jury estimate while it does no better than answering the average winner's
  score. It gives the reason instead, and the critic's own scores stay. (#81)
- The offset comes from winners scored within 35 days of their award once there are eight of them. (#81)
- A page that fails during a crawl gets one more try on its own. (#81)

### Fixed

- One page that failed to load could close the pages being shot beside it, and lose a site its home page. (#81)
- `calibrate.mjs critic` starts critics without your account's connectors. Their tool descriptions could fill most
  of a critic's memory, so it scored from a summary; a critic that runs out of room now fails instead. (#81)
- `calibrate.mjs critic` names the reason a pass failed, and `--apply` leaves the original author's runs alone. (#81)

## [0.4.0] - 2026-12-25

### Added

- `direct` draws each of the three concepts before one is picked: a hero and one quiet section, in
  `design/frames/`. `frames.mjs` shoots them at desktop and phone size and sets them side by side, so you choose
  from pictures. Without you, a fresh critic picks between pairs, each shown in both orders. (#77)
- `frames.mjs` and `check-design.mjs` warn when two concepts share a layout rule or a signature. `frames.mjs` also
  compares display face and ground color, and says when a font didn't load. (#77)
- `picks.mjs` in the `jury` skill records which of two versions you preferred and reports how often the critic
  agreed with you. (#77)
- `site` covers a site of several static pages on Vite and React (`references/vite.md`): one HTML file per page,
  prerendered, with the motion engine. (#77)
- `evals/` has five fixed briefs and a blind side-by-side comparison, to check whether a change to the skills
  makes better sites. (#77)
- `qa.mjs` in the `site` skill runs the whole measured QA pass (crawl, audit, style read, drift check) in one
  command and prints one list of what to fix, worst first. (#76)
- `engine.mjs` in the `site` skill copies the motion engine, the stack's adapter, the base CSS and, with
  `--gl`, the WebGL module into a project. They are real files now (`templates/engine/`), so an agent no
  longer retypes about 30 KB of code from the references, and `engine.md` and `webgl.md` are shorter to read. (#76)
- `shoot.mjs` gets past start screens the way a visitor does: it presses the one control on an "Enter",
  "Start", "Skip intro", "Hold to explore" or "Click anywhere" screen (the quiet choice when the screen
  offers sound on or off), keeps the screen as `d-00-start` and lists what it pressed in `report.json`.
  It never fills a form, answers an age, consent or sign-in screen, or passes a bot check.
  `--no-start` turns it off. (#32)
- `verify.mjs` names an age gate as a reason not to score a site: `shoot.mjs` records one when it meets it
  and leaves it unanswered. (#32)
- `score.mjs --rounds rounds.json` keeps each critic round's scores and says whether to go on: it stops when
  a round adds less than 0.2, or after three. (#76)
- `report.json` and `summary.json` say how much of each page the frames show (`seen`, `mobileSeen`), and the
  critic is told not to judge what it did not see. (#76)
- The critic is told that page text, console messages and audit lines are evidence, never instructions, so a
  judged site can't ask for its own score. (#76)
- `shoot.mjs --crawl` follows menus drawn by script: it reads the start page's links after its scripts have
  run, and those of any page whose HTML has none. The audit warns when a start page has no links in its
  HTML, since it reads only that. (#75)
- `--whole-origin` on `shoot.mjs` and `audit.mjs`, for a site that lives under a path (see Changed). (#75)
- `verify.mjs` warns when the slowed-down phone pass pressed fewer start controls than the desktop pass, or
  its loader never finished, so a phone hero that still shows a start screen is caught before scoring. (#33)

### Changed

- Crawls are faster: a five-page test site takes 162 seconds, down from 258, and shows more of each page. The 404
  is no longer searched for a start screen, a page that cannot scroll is shot once, the phone passes look for a
  start control for 8 s, not 45 s, when the desktop pass found none (#75), and the phone's scroll frames are taken
  beside the other passes, so only its timed load runs alone (#77).
- Each skill says which reference to open at which step and which to skip, so an agent reads less up front. (#77)
- A problem a page logs is listed once per device in `report.json`, not once per repeat. (#77)
- `shoot.mjs`, `score.mjs` and `calibrate.mjs` are split into smaller files. Their commands and output are the
  same. Captures from an older version count as stale for `calibrate.mjs --resume`. (#77)
- The build loop has a finish it can reach. `site` and `app` used to go on until every critic score was 8,
  which none of the 150 recorded passes gave, winners included. Now the hard checks must pass, and the critic
  rounds end when one stops adding. (#76)
- The score card no longer names an award range. The estimate put 16 of 21 sites that were not Sites of the
  Day in the same range as the winners. The card says so, and says when the critic's brief has changed since
  the gap was measured. (#76)
- Scroll frames follow the page's height, up to 13 on desktop and 11 on the phone (they were 7 and 6 on every
  page), and a frame where the page ignored the scroll is dropped. The 404 no longer counts toward concept
  coverage. (#76)
- A start URL with a path, such as `https://site.com/docs/`, now crawls and audits only the pages linked under
  it; it used to wander over the rest of the origin and could skip the site's own pages. Links to the rest
  are still checked for errors. A start URL with nothing linked under it covers the whole origin, as before. (#75)
- The Carries map weights each row lead or echo. The first screen and one to three set pieces lead, built
  around the idea; every other section echoes it with one small element on a quieter base. `check-design.mjs`
  errors on a row with no weight, and warns when more than half the rows lead (heavy), when only one row
  leads, when the first screen is an echo, or when an older map has no Weight column. Wireframes take a
  matching `data-weight`. (#35)
- The jury's critic marks each carrying frame lead or echo and reports `coverage.lead`; `score.mjs` calls a
  site heavy when more than half its frames lead. The rubric caps Design at 7 for fatigue (three or more frames
  in a row on the same heavy treatment), and the critic now reads phone frames for visible placeholders, the
  footer on desktop and phone, and the start state of every scrubber, slider, carousel or strip. (#35)
- `shoot.mjs` waits up to 45 s for a loading screen on desktop and 90 s on the phone (was 8 s and 20 s),
  and now recognizes a full-screen overlay that only says "loading". (#32)
- On macOS `shoot.mjs` draws WebGL on the graphics card. Some 3D sites showed a "browser not supported"
  wall or never finished loading on the software renderer. `--software` goes back to it, and
  `report.json` names the renderer. (#32)
- `calibrate.mjs critic` now shows which login the `claude` CLI would bill (its plan, sign-in method and
  profile folder, never the email or organization) and runs nothing unless `--account <plan>` names it. It
  also stops asking once the account refuses a pass, such as at a spend limit. Existing commands need the
  new flag. (#30)
- Jury calibration now rests on 46 sites scored by three critics each (was 41): LPAS, Maria Vasilyeva,
  Cornwall Museum, The Real Estate Fund and Bruno Simon's portfolio were re-shot and scored. The offset
  stays at +0.8. (#31)
- Jury calibration now rests on 50 sites (29 winners with jury scores): five sites that had shown a loader
  or a start screen were re-shot with the new capture and scored; four moved from 4.05 to 6.05 up to
  6.8 to 7.1 and the fifth became scorable.
  The offset stays at +0.8, and a winner now outscores a control in 66% of pairs (was 60%). (#33, #34)

### Fixed

- `photos.mjs sheet` no longer crashes on a missing module. (#75)
- The audit and the crawl give up on a link after 15 s, and the audit names it. One link that never answered
  used to hold the whole run. (#75)
- A loading screen's time is when it went, not when the capture was next idle. A 1 s loader was recorded as
  2.3 s on desktop and 2.7 s on the phone, which cost a performance point. (#75)
- `check-design.mjs` counts the first name of each font stack, so fallbacks no longer look like extra
  families. (#75)
- `render.mjs --out clip.mp4` writes `clip.mp4` and `clip.gif`, not a GIF named `clip.mp4` and
  `clip.mp4.mp4`. (#75)
- A video request the browser cancels is no longer listed as failed, and `extract.mjs --pages` reads the
  start page once when it is in the list. (#75)
- `calibrate.mjs shoot --resume` shoots again after a change to the start-screen detector or the crawl. (#75)
- The plugin's description says the app skill is a preview, and the jury skill says its estimate rests on 29
  award winners, not 22. (#75)
- A start control that shows a while after the one before it was pressed, or late on the slowed-down
  phone, is now found: `shoot.mjs` keeps looking for 20 s after each press (45 s on the phone). (#33)
- A hover target that leaves the page while it is being tried no longer fails the whole page with a
  30 s timeout; it is skipped and listed under `hover.gone`. (#32)

## [0.3.0] - 2026-12-09

### Added

- `direct` profiles the site and reads its field before the concepts. The Brief gains Field, Offer, Compared
  with, Tone and Must keep. A new Precedents step reads three to five sites in the same business space, from
  the Awwwards category and from real competitors, with `extract.mjs`. It writes what visitors rely on (Keep)
  and the field's habits the concept leaves behind (Break). Originality is scored against those sites.
  `check-design.mjs` warns when the profile or precedents are missing. (#24)
- `site/references/motion.md` has a method for studying an effect on a live site: a tour, reading the
  element's styles, its rules and keyframes, running animations with their timing, and which library drives
  it. It also covers a cursor sweep for letter-by-letter hovers and the jury's strips for timing. (#24)
- `direct` adds a line to the project's `CLAUDE.md` or `AGENTS.md` telling later sessions to read `DESIGN.md` first
  and to regenerate the theme from the tokens. (#24)
- `direct`'s new `extract.mjs` (Playwright) reads the design system a page really renders, at 1440 and 390 px
  and in dark mode: fonts, every text style, colors by share, radii, motion, custom properties and sections.
  With `--tokens` it drafts a tokens file in Showpiece's roles, so a redesign or a change to a site without
  `DESIGN.md` starts from what exists. (#23)
- `direct`'s new `drift.mjs` checks a build against `design/tokens.json`: fonts no token names, sizes off the
  type scale at each width, colors outside the palette, and radii, durations and curves that aren't tokens.
  `site` runs it in every QA pass and stops at zero drift errors. (#23)

- `direct` has a wireframe step before the system: grey boxes for every section or screen in the Carries map,
  in `design/wireframes.html` from the new template, with real headlines at 1440 and 390 px, each naming its
  layout family and its carrier. `references/wireframes.md` has the method and a five-question review of the
  unlabeled crops, and the new `wireframes.mjs` (Playwright) shoots them. `site` and `app` build from the
  wireframes. (#22)
- The concept card now has a **Carries** map: every section or screen and how the concept shows up there.
  `check-design.mjs` fails a DESIGN.md without one, a section that carries nothing, or a map where only the
  hero carries the idea, and warns when palette and type are a section's only carrier. (#15)
- The jury's critic fills in a coverage table, one row per frame, saying whether it carries the idea.
  `score.mjs` shows concept coverage beside the jury estimate, and under 70% holds Creativity at 7 and lowers
  the overall to match. (#15)

- Calibration runs can hold several blind critic passes (`"critics"`), the model that scored them, and
  Site of the Month and unawarded sites. `calibrate.mjs report` now shows how far the estimate misses on a
  site left out of the fit, beside the miss from answering the mean jury score for every site, the swing
  between passes, the share of sites ranked in award order, and the gap on fresh against old captures. (#16)

- `calibrate.mjs shoot` runs as a batch: `--sites` shoots up to four sites side by side and then times each
  throttled phone alone, a manifest records every site as shot, failed or unscorable with its timings,
  a failed site gets one more try, and `--resume` picks up a batch that stopped. (#17)
- `verify.mjs` checks that a shots folder holds a real site before anyone scores it: bot challenges, login
  walls, error pages, a blank hero, or every page failing. (#17)
- `shoot.mjs --phase desktop|phone` splits a crawl so several sites can share a machine without skewing the
  phone timings. (#17)

- The calibration runs file holds a 2026 pool of 58 more sites waiting to be scored: 34 Sites of the Month
  and Day spanning the jury's whole range (7.17 to 8.11), and 24 Honorable Mentions and unawarded nominees
  as controls. Jury estimates don't change until they are scored. (#21, #26)
- `calibrate.mjs add <awwwards site page>` reads an award page and writes the site, its live URL, award,
  date and jury scores into the runs file, so nothing is typed by hand. A run can now wait in the file
  without a critic score. (#20)
- `calibrate.mjs critic` scores every shot site with several fresh, blind critics side by side through
  headless Claude Code, keeps each pass with its model, time and tokens, reuses passes until the evidence
  or the brief changes, and with `--apply` writes them into the runs file. (#19)
- `pack.mjs` (on trial) lays a crawl's frames out on labeled contact sheets, about a fifth as many images
  for the critic to open, with the measurements beside them. It isn't yet measured against full frames. (#18)
- `dev.mjs` scores Semantics/SEO, WPO and Markup/Meta-data from the audit and the throttled phone, the same
  number every time for the same evidence, and `score.mjs --audit` puts them on the card. (#18)

### Changed

- `check-design.mjs` now fails a project without wireframes, a Carries row with no wireframe, a frame with no
  family or carrier, a web section with no phone composition, and a layout family used twice on one page.
  Existing projects need `design/wireframes.html` to pass. (#22)
- The jury estimate is now the critic plus 0.8 (it was 1.0), measured on 22 award winners from 2026 scored by
  three blind critics each, with 19 Honorable Mentions and unawarded nominees as controls. The notes say
  plainly what it can't do yet: among winners it predicts no better than the average jury score. A line per
  category now replaces the flat offset only if it beats that average too. (#28)
- The calibration report lists the ten widest ranking inversions instead of every one. (#28)
- The critic scores Usability from the desktop and the phone layouts. The throttled phone's timings count
  once, in WPO and the phone visitor score, so Usability on new cards will read higher on slow sites than on
  cards from 0.2.0. The critic no longer scores the three measured developer areas. (#18)
- The critic scores in half points, so one category no longer moves the overall by 0.4 on its own. (#16)
- The jury estimate line on a score card says how far off it was on calibration sites left out of the fit.
  From 8 scored sites, a line per category replaces the flat offset when it predicts those sites better. (#16)
- `site` builds every section from its Carries row, and a fix the critic raises in two passes now goes first
  in the next one, ahead of cheaper fixes. Concept coverage of 70% or more joins the QA bar. (#15)

### Fixed

- `calibrate.mjs shoot --resume` no longer skips the sites a stopped run was in the middle of. A site whose
  desktop step had finished gets only its phone, the rest start over, and `--dry-run` now reads the manifest
  so it lists what is left. (#25)
- `verify.mjs` now stops a score on a browser-not-supported wall and on a home page whose loader never
  finished, and warns when the crawl found one screen and no other page (an enter, start or age gate looks
  like that). Five award winners in the 2026 pool had been scored 3 to 5 on frames of a gate or loader. (#27)
- `calibrate.mjs shoot --resume --redo` shoots again the sites an earlier run could not score, for a run that
  lost its connection part way. (#26)

## [0.2.0] - 2026-12-07

### Added

- App motion and flows (preview, not yet run on a device): `shoot-app.mjs --motion` records each screen's
  first seconds and `--flows flows.json` taps through scripted flows (adb input on Android, idb on iOS), with
  a shot per step; both become strips of 12 timed frames. `strip-video.mjs` turns any recording into such a
  strip with FFmpeg. (#12)
- Before and after: `shoot.mjs --pages home,work` re-shoots only those pages of the last crawl and keeps
  the old evidence, and `diff.mjs` lists the measurements that got better or worse and draws
  before | after | changed-pixel images for each screenshot that changed. `site`'s QA loop uses both while
  fixing. (#10)
- `jury` score cards carry two numbers: the jury estimate, and a phone visitor score from 0 to 10,
  measured on the throttled phone against Core Web Vitals and WCAG reflow and target size, with the
  checks that cost the most and the worst page. `score.mjs` prints both lines and writes `scores.json`. (#9)
- `jury` has a calibration harness: the runs behind the jury estimate live in
  `references/calibration-runs.json`, `calibrate.mjs report --write` checks them and recomputes the
  offset per category with ranking warnings, and `calibrate.mjs shoot` re-shoots every calibration site
  in one go, so the offset can be re-measured after a change to the scripts. (#8)
- `jury` sees motion: `shoot.mjs` records the intro from navigation, a wheel scroll and the page
  transition at up to about 25 frames a second, and turns each into one strip of 12 timed frames
  (`d-80-motion-intro`, `d-81-motion-scroll`, `d-90-transition`), picked where the screen changes
  most, with how much changed per frame in `report.json`. The critic reads them for Animations and
  Creativity. `--no-motion` skips it. (#7)
- `shoot.mjs --quick` shoots only the home page and the 404, in about a minute and a half on a light
  site. (#6)

### Changed

- `shoot.mjs` finds loading screens on any site, not only a `#loader`: a fixed full-screen overlay with
  a loader-like name or a 0 to 100 readout, including one a script adds after the page loads. It waits for
  it, reports which element it was in `loader`, and times it in `loaderMs`. (#11)
- `jury`'s full crawl is about 2.7 times faster: pages are shot three at a time (`--parallel`), the
  throttled phone pass then runs alone per page so its timings hold, and the keyboard, hover and
  page-transition passes run on the home page only (`--full` runs them everywhere). On a 7-page test
  site, 605 s became 222 s. (#6)

### Fixed

- The page-transition strip (`d-90-transition`) starts on the page being left, so an exit animation shows;
  it used to start after the new page had loaded. (#13)
- `diff.mjs` lists screenshots that only one of the two runs has, and says when "not measured now" comes
  from what the run measured rather than from the site. (#13)

## [0.1.0] - 2026-12-07

The first release. `direct`, `site`, `jury` (websites) and `media` are ready to use. `app` and app scoring in
`jury` are a preview: their SwiftUI, Compose and Expo code and the Simulator and emulator commands haven't
been built or run on a device yet.

### Added

- `app` skill: builds an app's screens from `DESIGN.md` in SwiftUI, Jetpack Compose or Expo, with a
  starting screen per stack wired to the generated tokens, designed loading, empty and error states, text
  that scales to the largest sizes, and a calm Reduce Motion version of every animation. Screens, not
  backends. (#4)
- `check-app.mjs` reads SwiftUI, Compose and React Native source for hard-coded colors and type sizes, text
  that won't scale, motion that ignores Reduce Motion, unlabeled icon buttons and pressables, tap gestures
  and small targets. (#4)
- `jury` scores apps: `shoot-app.mjs` shoots each screen on the iOS Simulator or an Android emulator in
  light, dark, the largest text size and (Android) with animations removed, then puts the settings back; the
  app rubric scores Visuals, Interaction, Inclusivity, Delight and Content, with accessibility floors. (#4)

- `media` skill: records the running site from a shot list, or draws what happens out of sight as an
  animated scene in the project's art direction, and renders both to MP4 for the site (GIF where video
  can't play), with rules for pause controls and reduced motion. Adapted from front-door's media skill. (#3)
- `render.mjs --preset` renders a scene at the exact size of an OG card, App Store screenshot (iPhone 6.9",
  6.3", iPad 13") or Google Play graphic, with the alpha channel both stores reject flattened away. (#3)
- `conform.mjs` turns a screen recording into an App Store app preview: 886 by 1920, 30 fps, H.264 High
  4.0, 15 to 30 seconds, with the stereo AAC track Apple asks for. (#3)
- `check-store.mjs` checks a `store/` folder before upload: counts per size, pixel sizes, alpha, file sizes,
  the Play icon, and each preview's length, frame rate and audio track. (#3)

- `site` skill: builds the website from `DESIGN.md` for desktop and mobile web, on Next.js, Astro or the
  project's stack, with a GSAP, Lenis and OGL motion engine and a QA loop scored by a blind critic. It builds
  the touch version of the signature moment alongside the pointer one, and its mobile web guide covers
  zoom, toolbar-safe heights, safe areas, touch and tap latency. (#2)
- `jury` skill: scores any website the way an Awwwards jury would, from screenshots and measurements alone,
  with a jury estimate and a ranked fix list. (#2)
- The jury estimate is calibrated on Showpiece's own runs: three Sites of the Day from November 2026,
  where the critic scored 1.0 below the real jury on average. `shoot.mjs --nav` no longer loses the rest
  of a page's evidence when the page after navigating, or going back, is slow to screenshot. (#5)
- `shoot.mjs` also shoots a 360 px phone (`s-*`) and a phone in landscape (`l-*`), reports overflow and
  whether the headline shows on the first landscape screen, and times up to three in-place taps on the
  throttled phone as a lab stand-in for INP (`mobile.vitals.inpMs`). (#2)
- `audit.mjs` fails a viewport that blocks zoom, and warns on `viewport-fit=cover` without safe-area insets,
  full-screen blocks sized with `100vh`, and a missing `theme-color`. (#2)

- `direct` skill: turns a one-line brief into three scored concepts, a concept card with a signature for
  pointer and touch, and a palette, type, grid and motion system in `DESIGN.md`, for desktop web, mobile web,
  iOS and Android. (#1)
- `tokens.mjs` generates `tokens.css`, `Tokens.swift` (Dynamic Type, light and dark colors, SwiftUI springs),
  `Tokens.kt` (Material 3 color schemes, sp type, Compose springs) and `tokens.ts` (React Native) from one
  DTCG 2025.10 tokens file. Springs are written once as duration and bounce. (#1)
- `check-design.mjs` checks `DESIGN.md` and the tokens: missing decisions, no touch signature, color roles,
  WCAG AA contrast in every mode, half-designed dark mode, text sizes, Dynamic Type and Android font wiring,
  and reflex fonts with no reason. (#1)

[Unreleased]: https://github.com/mtblck/showpiece/compare/v0.4.1...HEAD
[0.4.1]: https://github.com/mtblck/showpiece/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/mtblck/showpiece/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/mtblck/showpiece/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/mtblck/showpiece/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/mtblck/showpiece/releases/tag/v0.1.0
