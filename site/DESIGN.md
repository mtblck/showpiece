# Showpiece site: design

Written with Showpiece's own `direct` skill (0.2.0). The `site`, `media` and `jury` passes read this first.

Tokens: `design/tokens.json`

## Brief

- Subject: Showpiece, a free Claude Code plugin that art-directs, builds and scores websites and iOS and Android apps the way award juries score them.
- Audience: developers and designers who already use Claude Code and are tired of generated sites that all look the same. They know what a design system and an award site are; they haven't heard of Showpiece.
- Job: in one screen, show that it holds a design to a jury's bar and proves it with evidence; then show the five skills and how it scores; then install (held until the repo is public).
- Platforms: desktop web, mobile web.
- Assets given: none beyond the repo: README, CHANGELOG, the jury rubric, the calibration runs, and this site's own scores once the jury has run.
- Constraints: served at mattblack.space/skills/showpiece/ like Crawlspace, Logowright, Reelwright and Front Door: React 19, Vite, prerendered, CSP `script-src 'self'`, self-hosted fonts, light and dark themes with the portfolio's toggle, tipjar Support button. No install links until Matt makes the repo public.

## Assumptions

- The site may show its own jury scores, because they are real output of the plugin on this site. They are dated and say which version scored them and that the critic is a blind Claude subagent, not a human jury.
- "Judged the way award juries judge" is the promise visitors should remember; the plugin is not affiliated with Awwwards, and the site says so.
- No logo exists yet; the wordmark is set in the display face, and the mark is a raised score card.

## Concepts

| | Territory | Idea | Anchor | Signature | O | F | Fe | P |
|---|---|---|---|---|---|---|---|---|
| A | Material: the jury's score card | The site holds up its own score: judges' cards, one per criterion, raised over the work | Showpiece's jury scores Design 40, Usability 30, Creativity 20, Content 10, and it scored this site | four cards flip up to this site's real scores; pointing at one turns it to the evidence behind the number | 5 | 5 | 4 | 2 |
| B | Formal system: the spec sheet | Every element carries its redline: token name, size, color role | Showpiece writes one tokens file for four platforms | a Spec switch draws redlines over the whole page | 3 | 4 | 4 | 4 |
| C | Process: brief to score | The page is one build: a one-line brief turns into concepts, a system, a site and a score as you scroll | the skills run in that order | scroll scrubs the brief sentence through each stage | 4 | 4 | 3 | 3 |

Scores 1 to 5: originality, fit, feasibility on every named platform, portability (lower is better).

Pick: A, because the jury is what no other design plugin has, and the cards show it with real numbers instead of claims. Borrowed from a runner-up: C's order for the overview (brief, concepts, system, build, score).

## Concept card

- Idea: Showpiece holds up a score card for your site, the way a judge does, and this site holds up its own.
- Anchor: the jury skill scores four weighted criteria with evidence from screenshots, and it scored this site before it shipped.
- Metaphor: a judges' table: numbered cards, a tally, a placard per entry, marker on card stock.
- Signature: in the hero, four score cards rise one after another and flip from blank to this site's real scores; pointing at a card turns it over to the one line of evidence behind the number.
- Signature on touch: the cards rise as the hero settles; a tap turns a card to its evidence and a second tap turns it back, with the tally underneath always visible.
- Emotion: the small held breath before the scores go up, then a verdict you can check.
- Motion verb: raised like a judge's card: up from below, a quarter-turn flip, a short settle.
- Screenshot: the black-on-white numerals of four cards held up over the headline, with the weighted total under them.

## System

### Palette

| Role | Light | Dark | From |
|---|---|---|---|
| ground | #ECECE8 | #121214 | the gray felt of a judging table; the dark of the room when the lights drop |
| ink | #121214 | #F0EFEA | marker on card stock |
| muted | #55554F | #A4A4A0 | pencil notes in the margin of a score sheet |
| line | #121214 at 14% | #F0EFEA at 16% | the ruled lines of the score sheet |
| accent | #B8105F | #FF6AAE | the magenta marker judges circle a score with |
| onAccent | #FFFFFF | #121214 | text on a marker fill |
| surface | #FFFFFF | #1D1D21 | the card stock itself, and raised panels |

Modes: both, because every mattblack.space skill site follows the visitor's setting and has the portfolio's toggle. The score cards stay white card stock with ink numerals in both modes; they are objects, not UI.

### Type

| Role | Family | Weights | Source and license |
|---|---|---|---|
| display | Big Shoulders Display | 700, 800 | Google Fonts, SIL OFL 1.1, self-hosted from @fontsource-variable/big-shoulders-display |
| text | Host Grotesk | 400, 500, 600 | Google Fonts, SIL OFL 1.1, self-hosted from @fontsource-variable/host-grotesk |
| mono | JetBrains Mono | 500 | Google Fonts, SIL OFL 1.1, already self-hosted by the portfolio |

Scale: display 52 to 176 px, uppercase, tracking -1 px at 52; title 30 to 64 px; score numerals 64 to 120 px in the display face with tabular figures; body 17 to 18 px at 1.5; label 13 px mono. From the library pairing "Big Shoulders Display, uppercase and huge, with Host Grotesk for text": the condensed industrial cut reads like the numerals on a scoreboard or a judge's card.

### Grid and rhythm

- Web: 12 columns at 1440 px, 24 px gutter, 64 px outer margin, content capped at 1240 px; 4 columns at 390 px, 16 px gutter, 20 px margin. Display type hangs on the left column edge; numerals sit on a shared baseline.
- Native: not in scope for this site.
- Section rhythm: the hero takes a full small-viewport screen; sections alternate tight (64 px) and open (160 px) so the score sections breathe and the skill lists read close.

### Shape

Everything is square except the score cards, which have the 8 px corners of real card stock.

### Motion

- Verb in practice: enter rises 24 px from below and settles; a score card flips a quarter turn on its vertical axis to reveal its back; press sinks 2 px; between pages the header holds still and the content rises.
- Curves: one family, ease out [0.16, 1, 0.3, 1] for enters; the flip uses the `snap` spring (350 ms, bounce 0.2); everything else `settle` (500 ms, no bounce).
- Idle: the raised score cards sway by up to 0.6 degrees, one after another, as if held by hand; once each time they come into view, under five seconds.
- Reduced motion: the cards show their scores at rest, without rising or swaying; flips become an instant swap; no scroll reveals.
- Haptics (native): none; web only.

## Platforms

### Desktop web

Sticky header with the wordmark, the page links, GitHub (when public), theme toggle. Overview: the hero (headline left, four cards right on a tilted row), the run (brief to score in five steps, a horizontal index), the five skills as an index list with what each reads and writes, "Made with itself" (this site's three concepts and the pick, set as a score sheet), and the jury tally. Pointer: pointing at a card turns it over.

### Mobile web

At 360 to 390 px the cards sit in a 2 by 2 block under the headline, large enough to tap (each at least 120 px wide). Tap turns a card; the tally sits under the block. Navigation is a Menu `<details>` in the header. The skill index becomes stacked rows. Copy never says hover or click.

### iOS

Not in scope for this site.

### Android

Not in scope for this site.

## Composition

```
Overview, desktop
+--------------------------------------------------------------+
| SHOWPIECE   Overview  Skills  Jury           [Install] [◐]   |
+--------------------------------------------------------------+
| SCORED                           [ DES 7 ]   [ USA 8 ]        |
| BEFORE IT SHIPS                  [ CRE 7 ]   [ CON 8 ]        |
| one line of what it is           7.4 weighted · scored 7 Dec  |
+--------------------------------------------------------------+
| 01 Brief  02 Concepts  03 System  04 Build  05 Score   (run)  |
+--------------------------------------------------------------+
| direct  ...........  reads a brief, writes DESIGN.md + tokens |
| site    ...........  builds it, shoots it, fixes until 8      |
| media / app / jury                                            |
+--------------------------------------------------------------+
| Made with itself: A 5 5 4 2  ●picked | B ... | C ...          |
+--------------------------------------------------------------+
| Tally / install placard / footer                              |
```

## Genericness test

A generic model given "a site for a design plugin" lands on a dark page with a purple-blue glow, a centered "Design that wows" headline, three feature cards and a fake testimonial. Changed: no glow, no centered hero; the hero is the site's own real score held up on cards; features are an index list with real inputs and outputs; the only proof is this site's dated scores and the calibration runs. The reflex fonts (Inter, Instrument Serif) are replaced by a scoreboard condensed and a grotesk with character.

## Decisions

- The score cards are white in dark mode on purpose: they are physical card stock.
- The display face is uppercase only for headlines and numerals, never for body or buttons.
- Regenerate the CSS with `node ../skills/direct/scripts/tokens.mjs design/tokens.json --out src/generated --targets css` from `site/`. Never edit `generated/tokens.css` by hand.
- The cards show the jury's latest real run on this site (data.js `SCORECARD`), even when it is under 8. Rescore with the jury skill and update data.js, `media/run.html` and the cards in `media/concept-a.html` together, then re-render the loop, its poster (`--still --at 7.5`) and the mock; never round a score up. Since 0.4.1 there is no jury estimate, so none is shown. The fix list on the jury page comes from the same run.
- On desktop the hero cards sit two by two so they fill the column beside the headline; the concept A mock keeps its original row of four, since it shows the concept as drawn.
- The run loop opens on its finished frame (`LOOP.start`), so the first look is never four empty stations.
- On phones the run loop is hidden and its legend list carries the five steps, because five stations at 390 px shrink below readable type.
