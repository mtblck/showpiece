# Research behind the direct guidelines

Sources for each [R] in `guidelines.md`. "Read" means the page was opened for this file on the
date given; "secondhand" means the claim comes from another project's notes and wasn't
re-checked here.

## [R1] How award juries score websites

Awwwards scores Design 40%, Usability 30%, Creativity 20% and Content 10%, with a separate
developer review of semantics and SEO, animations, accessibility, performance, responsive design
and markup. Sites of the Day average about 7.2 to 7.6 out of 10.
Secondhand: juliobsz/skills, `jury/references/quality-bar.md`, which says it was verified
against https://www.awwwards.com/about-evaluation/ in October 2026. That page wasn't reachable
from the sandbox this file was written in (2026-12-07). Re-check before changing a weight.

## [R2] What recent winning sites do

Patterns from 2026 Sites of the Day and agency sites, probed in a browser by the author of
/awwwards (October 2026): type does most of the work, usually one neo-grotesk plus at most one
contrasting voice; display sizes of 60 to 200+ px with tracking around -0.02 to -0.05em and
leading 0.85 to 1.0; small, confident UI text in the corners; mostly monochrome palettes or one
committed field color; one signature interaction with the rest quiet; the native cursor kept on
19 of 19 sites probed, with a follower on 4; something moving at rest on 16 of 19. The list of
defaults to avoid (cream and terracotta, acid accent on black, card kits, purple gradients,
reflex fonts, eyebrow labels) comes from the same notes.
Secondhand: juliobsz/skills, `awwwards/references/art-direction.md` and `typography.md`
(MIT), read 2026-12-07.

## [R3] Phones are most of the web

StatCounter, desktop vs mobile vs tablet, worldwide, November 2026: mobile 60.9%, desktop
37.52%, tablet 1.58%. https://gs.statcounter.com/platform-market-share/desktop-mobile-tablet/worldwide
(read 2026-12-07).

## [R4] Contrast, target size, motion: WCAG 2.2

- 1.4.3 Contrast (Minimum), AA: 4.5:1 for text, 3:1 for large text.
- 1.4.11 Non-text Contrast, AA: 3:1 for UI components and focus indicators.
- 2.5.8 Target Size (Minimum), AA: 24 by 24 CSS px.
- 2.3.3 Animation from Interactions (AAA) and the `prefers-reduced-motion` media query.
https://www.w3.org/TR/WCAG22/. The page wasn't reachable from the sandbox on 2026-12-07; these
are the published 2.2 thresholds. Apple's accessibility guidance uses the same 4.5:1 for text up
to 17 pt [R5].

## [R5] Apple Human Interface Guidelines

Read 2026-12-07 from https://developer.apple.com/design/human-interface-guidelines/accessibility
and https://developer.apple.com/design/human-interface-guidelines/typography:

- Default text size on iOS and iPadOS is 17 pt, the minimum 11 pt.
- Minimum control size on iOS and iPadOS: 44 by 44 pt (28 by 28 pt at the smallest).
- "Ideally, give people the option to enlarge text by at least 200 percent", through Dynamic
  Type or custom UI. Text styles scale with the system text size.
- Contrast: WCAG AA, 4.5:1 for text up to 17 pt.

## [R6] Android and Material

- Touch targets of at least 48 by 48 dp:
  https://developer.android.com/guide/topics/ui/accessibility/apps (read 2026-12-07).
- Font scaling up to 200% since Android 14, and Google asks apps to test at 200%:
  https://developer.android.com/about/versions/14/features (read 2026-12-07).
- Predictive back is on by default, and system back animations are on by default since Android
  15 for apps that support it:
  https://developer.android.com/guide/navigation/custom-back/predictive-back-gesture (read 2026-12-07).

## [R7] SwiftUI springs

`Spring(duration:bounce:)`, iOS 17 and later: duration "is approximately equal to the settling
duration"; bounce 0 is critically damped, up to 1.0 undamped, down to -1.0 overdamped. A damping
ratio of 1 "will smoothly decelerate to its final position without oscillating".
https://developer.apple.com/documentation/swiftui/spring/init(duration:bounce:) and
https://developer.apple.com/documentation/swiftui/spring/dampingratio (read 2026-12-07).

`tokens.mjs` converts with mass 1: stiffness = (2π / duration)², damping ratio = 1 − bounce for
bounce ≥ 0 and 1 / (1 + bounce) below 0. This is the standard relation between a damped
oscillator's period and ratio; the tests check a critically damped spring doesn't overshoot and
a bouncy one does. Check a converted spring by eye on a device before trusting it for a
signature moment.

SwiftUI's `Animation.default` is `spring(response:dampingFraction:blendDuration:)` with response
0.55 and damping fraction 1.0:
https://developer.apple.com/documentation/swiftui/animation/default (read 2026-12-07).

## [R8] Compose springs

"spring creates a physics-based animation between start and end values", taking a damping ratio
and a stiffness, and "spring is used as the default AnimationSpec by many animation APIs, such as
animate*AsState and updateTransition". https://developer.android.com/develop/ui/compose/animation/customize
(read 2026-12-07).

## [R9] Viewport units and safe areas on phones

The small, large and dynamic viewport units (`svh`, `lvh`, `dvh`) exist because mobile browser
toolbars change the viewport height; `env(safe-area-inset-*)` keeps content clear of notches and
home indicators. MDN: https://developer.mozilla.org/en-US/docs/Web/CSS/length and
https://developer.mozilla.org/en-US/docs/Web/CSS/env. Not reachable from the sandbox on
2026-12-07; re-read before changing the rule.

## [R10] Liquid Glass

"Liquid Glass forms a distinct functional layer for controls and navigation elements, like tab
bars and sidebars." "Standard components from system frameworks pick up the appearance and
behavior of this material automatically." "Don't use Liquid Glass in the content layer."
https://developer.apple.com/design/human-interface-guidelines/materials (read 2026-12-07).

## [R11] Material 3 Expressive in Compose

Compose Material 3 1.5.0 is the stable release as of December 2, 2026. Its notes graduate the
Expressive theming and components (buttons, FAB menu, floating toolbar, list items) out of
experimental.
https://developer.android.com/jetpack/androidx/releases/compose-material3 (read 2026-12-07).

## [R12] Design tokens format

Design Tokens Format Module 2025.10 (W3C Community Group): `$value`, `$type`, `$description`,
`$extensions`; colors as `{ colorSpace, components, alpha, hex }`; dimensions as
`{ value, unit: px | rem }`; durations as `{ value, unit: ms | s }`; `cubicBezier` as four
numbers with x in 0..1; `typography` composites; aliases as `{group.token}`.
https://github.com/design-tokens/community-group, `technical-reports/format/` and
`technical-reports/color/` (read 2026-12-07).

## [R13] Low-fidelity layouts find most of the same problems

- Virzi, Sokolov and Karis, "Usability problem identification using both low- and high-fidelity
  prototypes", CHI 1996: substantially the same sets of usability problems were found with paper
  and high-fidelity prototypes, and the authors conclude low-fidelity prototypes are useful
  throughout development, not only at the start.
- Walker, Takayama and Landay, "High-fidelity or low-fidelity, paper or computer? Choosing
  attributes when testing web prototypes", HFES 2002: no difference in the number of problems found
  by fidelity, but some difference in which kinds; participants commented more on computer
  prototypes.
- Limits: these studies test usability with people, not award-style visual judgment, and one study
  in the same review found paper sessions took about 30% longer. Nothing here shows that grey boxes
  raise a jury score; the step is here to catch structure (a section with no carrier, a repeated
  layout, a squeezed phone) before it is built, which the Showpiece jury otherwise finds only after.
Secondhand: summaries of both papers at https://measuringu.com/prototype-fidelity/ and the CHI 1996
paper's page at chi1996.acm.org, via a web search on 2026-12-08. Neither page could be fetched from
the sandbox this was written in; re-read the papers before leaning on a number.

## [R14] Visitors expect a site to work like the sites they already use

Jakob's Law, from Nielsen Norman Group: users spend most of their time on other sites, so they
prefer yours to work the same way as the ones they already know. Secondhand: the page
https://www.nngroup.com/videos/jakobs-law-internet-ux/ couldn't be fetched from the sandbox on
2026-12-08 (the host is blocked there), so this is the law as widely quoted, not as re-read.
Re-check it before leaning on it further.

Awwwards lists sites by category at https://www.awwwards.com/websites/<category>/, with 27
categories from architecture to web-interactive, read in a browser on 2026-12-08.
`/websites/sites_of_the_day/<category>/` returns 404, so a category page mixes winners and
nominees; a site's own page shows whether it won. The approach of studying real references
before designing comes from ethanplusai/designtaste's design-taste skill (MIT), read
2026-12-08. That skill clones one reference's whole system, and Showpiece deliberately
doesn't (see guidelines section 1).

## [R15] Compare several drawn options, side by side

- Dow, Glassco, Kass, Schwarz, Schwartz and Klemmer, "Parallel Prototyping Leads to Better Design Results, More
  Divergence, and Increased Self-Efficacy", ACM TOCHI 2010: novice designers who made several web ads before
  getting critique did better on click-through and expert ratings, and made more varied designs, than those who
  revised one ad at a time. https://cs303.stanford.edu/papers/ParallelPrototyping2010-final.pdf
- Models judging pictures agreed with people more often when picking between two than when giving scores, by a
  margin that varied a lot between models: "MLLM-as-a-Judge", https://arxiv.org/pdf/2402.04788. UI-Bench
  compares designs in pairs because it found absolute ratings too noisy: https://arxiv.org/pdf/2508.20410.
- Judges can favor the left or the right option whatever it holds, so each pair is shown in both orders:
  "Judging the Judges", https://arxiv.org/html/2406.07791v6 (a study of text, not pictures).
- Showpiece's own critic gives scores that bunch: over 150 passes on 50 sites, Design never went above 7.5
  (`jury/references/calibration.md`).
- Limits: the prototyping study is about people making banner ads, not models making sites, and nothing here
  shows that style frames raise a jury score. Secondhand: search summaries of these papers, read 2026-12-25;
  re-read them before leaning on a number.
