<!-- Adapted from juliobsz/skills jury/references/calibration.md (MIT, see NOTICE). Showpiece's own runs
     (Dec 7 2026) come first; the two earlier runs are the original author's, with their version of the
     scripts, kept for comparison. -->

# Calibration: the critic against real juries

The critic scores stills and measurements under a strict rubric. A real jury browses the live
site, feels the motion, hears the sound, and doesn't run axe or throttle a phone. The two scales
differ, and this file holds the measured gap.

**This file is for the agent writing the score card, never for the critic.** A critic that knows
the gap scores toward it. The jury scores below appear nowhere in `quality-bar.md` for the same
reason.

## Showpiece runs (Dec 7 2026)

Scored on Matt's Mac with Showpiece's scripts at the 0.1.0 release branch (`shoot.mjs --crawl --nav`,
`audit.mjs`, one fresh critic per site with only `quality-bar.md` and the evidence), two to four weeks after
each award. Jury scores are from each site's awwwards.com page and were kept apart from the critics.

| Site of the Day | | Overall | Design | Usability | Creativity | Content |
|---|---|---|---|---|---|---|
| Carter Ogunsola, Nov 19 2026 (carterogunsola.com, 9 pages) | jury | 7.51 | 7.38 | 7.53 | 7.79 | 7.38 |
| | critic | 6.6 | 7 | 6 | 7 | 6 |
| Polpharma Biologics, Nov 25 2026 (polpharmabiologics.com, 9 pages) | jury | 7.36 | 7.31 | 7.33 | 7.56 | 7.27 |
| | critic | 6.7 | 7 | 6 | 7 | 7 |
| Santal, Nov 15 2026 (santalarch.com, one page) | jury | 7.25 | 7.42 | 6.89 | 7.43 | 7.29 |
| | critic | 5.8 | 7 | 4 | 6 | 6 |

| Developer areas | | Sem/SEO | Anim | A11y | WPO | Resp | Markup |
|---|---|---|---|---|---|---|---|
| Carter Ogunsola | jury | 7.40 | 8.20 | 7.00 | 7.60 | 8.00 | 7.80 |
| | critic | 6 | 6 | 5 | 5 | 6 | 5 |
| Polpharma Biologics | jury | 7.20 | 8.00 | 7.20 | 7.40 | 7.80 | 7.20 |
| | critic | 5 | 6 | 4 | 5 | 6 | 5 |
| Santal | jury | 6.80 | 8.60 | 7.20 | 7.60 | 7.80 | 7.20 |
| | critic | 4 | 5 | 2 | 2 | 4 | 5 |

Also scored: Clinia (clinia.com, Honorable Mention, Nov 9 2026), critic overall 6.4 (Design 7, Usability 5,
Creativity 7, Content 7). Awwwards publishes jury scores only on Site of the Day pages; an Honorable
Mention's page shows community votes, so there is no jury number to compare it with.

The motion strips (`d-80`, `d-81`, `d-90-transition`) came after these runs. The critic now
sees how motion plays, which should narrow the Animations gap (2.6); re-run calibration to measure it.

Since these runs (Dec 8 2026) the critic scores in half points, scores Usability from the desktop and the
phone layouts instead of the throttled phone's timings, and leaves Semantics/SEO, WPO and Markup/Meta-data to
`scripts/dev.mjs`. The numbers above and the offsets below predate all three, so the Usability gap in
particular should shrink: re-score these sites before trusting the offset on a new card.

## The 2026 pool (picked Dec 8 2026, not yet scored)

`calibration-runs.json` now also holds 58 sites from 2026 that wait for a capture and a critic, picked from
awwwards.com on Dec 8 2026 by reading every 2026 Site of the Day page (341 of them, Jan 1 to Dec 8):

- **34 with jury scores:** the 11 Sites of the Month awarded so far (January to November), and for each
  month, December's first week included, the Site of the Day with the highest jury overall and the one with
  the lowest. One of April's two was dropped on Dec 8 2026 (fresque.ruinart.com): its page is a form to
  fill out before the site opens, so there is nothing to shoot.
- **24 controls with no jury scores:** 12 Honorable Mentions and 12 nominees that got no award, one from
  each month where the listings reached one. A nominee from the last few weeks can still be awarded: run
  `calibrate.mjs add` on its `source` again before the report, and its award updates.

What the 341 pages say about the scale: every Site of the Day in 2026 scored between 7.17 and 8.11 overall,
and most sit low in that range (10th percentile 7.22, median 7.34, 90th 7.61). The three sites
calibrated so far (7.25 to 7.51) sit in the crowded middle. The pool's winners span the whole range, so the
fit can finally show whether the critic follows the jury upward.

Most of these sites were awarded months ago and may have changed since. The report's "age of the capture"
line compares the gap on fresh and old captures; read the offsets with it.

## Earlier runs (the original author's, Oct 15 2026)

Scored by the author of /jury (juliobsz/skills) with its own scripts, a week after each award.

| Site of the Day | | Overall | Design | Usability | Creativity | Content |
|---|---|---|---|---|---|---|
| Maria Vasilyeva portfolio, Oct 9 2026 (mariavasilyeva.com) | jury | 7.28 | 7.31 | 7.02 | 7.56 | 7.33 |
| | critic | 6.15 | 6.5 | 5.0 | 7.0 | 6.5 |
| LPAS architecture studio, Oct 10 2026 (lpas.com) | jury | 7.24 | 7.19 | 7.19 | 7.31 | 7.50 |
| | critic | 6.10 | 6.5 | 5.5 | 6.5 | 5.5 |

## Measured offsets

<!-- calibrate:start -->
Generated by `scripts/calibrate.mjs report --write` on 2026-12-08 from `calibration-runs.json`: 3 runs on Showpiece's scripts. Gap is jury minus critic, so a positive number is what the critic scored below the jury.

| Category | Mean gap | Min | Max | Runs |
|---|---|---|---|---|
| Overall | 1.01 | 0.66 | 1.45 | 3 |
| Design | 0.37 | 0.31 | 0.42 | 3 |
| Usability | 1.92 | 1.33 | 2.89 | 3 |
| Creativity | 0.93 | 0.56 | 1.43 | 3 |
| Content | 0.98 | 0.27 | 1.38 | 3 |

| Developer area | Mean gap | Min | Max | Runs |
|---|---|---|---|---|
| Sem/SEO | 2.13 | 1.40 | 2.80 | 3 |
| Anim | 2.60 | 2.00 | 3.60 | 3 |
| A11y | 3.47 | 2.00 | 5.20 | 3 |
| WPO | 3.53 | 2.40 | 5.60 | 3 |
| Resp | 2.53 | 1.80 | 3.80 | 3 |
| Markup | 2.40 | 2.20 | 2.80 | 3 |

**Jury estimate offset: +1.0** (the mean overall gap, to one decimal). Overall spread across runs: 0.79.

**Error on a site left out of the fit** (mean, in points): flat offset 0.44, and 0.14 for answering the mean jury score whatever the critic said. Until a method beats that last number, the estimate says little about where a winner falls among winners. A line per category is fitted from 8 scored sites.

**Ranking:** 2 of 3 pairs of sites with different awards are in the right order (67%).

Ranking warnings (the critic ordered these against their awards):
- Clinia (Honorable Mention) scored 6.4 from the critic, above Santal (Site of the Day) at 5.8
<!-- calibrate:end -->

## What the gap says

- **Overall: the critic ran 0.66 to 1.45 below the jury on Showpiece's three runs, 1.0 on average.** The
  two earlier runs, on the original scripts, were 1.13 and 1.14 below. All five are winners: the gap on
  weaker sites is still not measured.
- **Design is the closest category** (0.37 below on average), then Creativity (0.93) and Content (0.98).
- **Usability carries the gap** (1.92 below on average, 2.89 on Santal). The critic reads the throttled
  phone, the 360 px phone and landscape; the jury mostly judges on a desktop. Santal had a 43.5 s throttled
  mobile LCP, a 1168 ms tap, 9 fps scrolling, a "rotate your phone" block in landscape and no visible focus,
  and still got 6.89 for Usability from the jury.
- **Developer areas: 2.1 to 3.5 below on average** (Semantics/SEO 2.13, Animations 2.6, Accessibility 3.47,
  WPO 3.53, Responsive 2.53, Markup 2.4), and uneven from site to site. No offset is usable there.
- **Among winners, the estimate adds nothing yet.** Leaving each site out of the fit in turn, the flat offset
  misses its jury score by 0.44 on average. Answering the mean jury score for every site misses by 0.14,
  because recent Sites of the Day all land between 7.2 and 7.5. The estimate earns its place only by telling
  winners from the rest, and that needs runs on Honorable Mentions and unawarded nominees (the ranking line
  in the block above) and many more scored winners.
- **A constant offset per category would change nothing.** The overall is a weighted sum, so those offsets
  add up to the flat one. From 8 scored sites `calibrate.mjs` also fits a line per category and uses it only
  if it beats the flat offset on sites left out.
- **The band can't come from the offset alone.** Clinia, an Honorable Mention, scored 6.4 from the critic,
  above Santal's 5.8, a Site of the Day. With three runs and a 0.8 spread, the estimate places a site near
  the bands, not inside one.

## Using it on a score card

- **Jury estimate = critic overall + 1.0** (`scripts/score.mjs --critic` does the sum from the runs file). Write it as "about 7.2", never with two decimals, and say it
  comes from three sites, all of them winners.
- Give the band as a range with that caveat: Honorable Mention from 6.5, recent Sites of the Day 7.2 to 7.6,
  and an estimate within about 0.4 of a line could fall on either side.
- Leave the critic's own scores and fix list as they are. The fixes are real even where a jury would
  forgive them, and the strict scale is what makes the list useful.
- Don't estimate jury scores for the developer areas.

## Adding a run

The runs live in `calibration-runs.json` next to this file, and `scripts/calibrate.mjs` does the arithmetic.
Neither file goes to the critic.

1. Pick a Site of the Day from one to four weeks ago, so the live site is the one the jury scored, and add
   it: `node $SKILL/scripts/calibrate.mjs add https://www.awwwards.com/sites/<slug>` reads its award page
   (one page per call; awwwards.com isn't reachable from a cloud sandbox, so run it on your own machine or
   pass a saved copy of the page) and writes the site, its live URL, the award, the date and the jury's ten
   scores into the runs file. Honorable Mentions and unawarded nominees have no published jury scores
   (checked on two Honorable Mention pages and one nominee page, 2026-12-08), so they are added with
   `"jury": null` and only count toward the ranking check. A Site of the Month's page can read as a Site of
   the Day: add `--award sotm`.
2. Shoot it: `node $SKILL/scripts/calibrate.mjs shoot --only <host>` runs `shoot.mjs --crawl --nav` and
   `audit.mjs` into `.jury/calibration/<host>/`. Leave out `--only` to shoot every run in the file: two
   sites side by side (`--sites`, up to 4), then each site's throttled phone passes alone so their timings
   hold. `manifest.json` in the output folder records each site as shot, failed or unscorable (what
   `verify.mjs` found: a bot wall, an error page, a stuck loader, a blank hero), its seconds, and a hash of the capture
   scripts and of the evidence. A failed site gets one more try; `--resume` skips what is already shot with
   the same scripts, so a batch that stops can be started again. Only score sites marked shot.
3. Score it. `node $SKILL/scripts/calibrate.mjs critic --passes 3 --parallel 4 --apply` runs three fresh,
   blind critics on every site the manifest marks shot, four at a time, through headless Claude Code
   (`claude -p`, so it needs a machine where Claude Code is signed in; a cloud session's container isn't).
   Each critic works inside the site's folder with a copy of the rubric and the same brief the skill uses,
   and can't see the runs file or this one. Passes are kept in `<host>/critics/` with their model, seconds
   and tokens, and reused until the evidence or the brief changes. `--pack` scores from a critic pack;
   `--apply` writes the passes into the runs file. Without the CLI, score each site with a fresh critic as
   in step 4 of the skill.
4. Add the run to `calibration-runs.json` with the jury's scores, the critic's scores, the date scored, and
   `"scripts": "showpiece"`. Record `"model"` (the model that scored it: an offset measured with one model
   doesn't carry to the next) and, when you have them, `"rubric"` and `"shoot"` versions. For several blind
   passes on the same evidence, list them in `"critics": [...]` instead of `"critic"`: the run then counts
   as the median per category, and the report shows the swing between passes. Awards are `sotm`, `sotd`,
   `hm` and `none` (a nominee without an award); the last two need no jury scores and feed the ranking check. To re-measure after a change to the scripts, re-score the existing sites and
   replace their critic scores rather than adding duplicates.
5. `node $SKILL/scripts/calibrate.mjs report --write` checks the file, prints the gaps, and rewrites the
   "Measured offsets" block above. If the offset moves, update the prose in "What the gap says" and the
   offset in the score card.
