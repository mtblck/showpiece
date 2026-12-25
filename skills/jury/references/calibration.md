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

## First Showpiece runs (Dec 7 2026, replaced by the panel below)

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
`scripts/dev.mjs`. The tables above predate all three and are kept as history: the same four sites were
scored again in the panel below, and the runs file and the offsets hold only the new scores.

## The 2026 pool (picked Dec 8 2026, scored Dec 9 2026)

`calibration-runs.json` holds 58 more sites from 2026, picked from awwwards.com on Dec 8 2026 by reading
every 2026 Site of the Day page (341 of them, Jan 1 to Dec 8):

- **34 with jury scores:** the 11 Sites of the Month awarded so far (January to November), and for each
  month, December's first week included, the Site of the Day with the highest jury overall and the one with
  the lowest. One of April's two was dropped on Dec 8 2026 (fresque.ruinart.com): its page is a form to
  fill out before the site opens, so there is nothing to shoot.
- **24 controls with no jury scores:** 12 Honorable Mentions and 12 nominees that got no award, one from
  each month where the listings reached one. A nominee from the last few weeks can still be awarded: run
  `calibrate.mjs add` on its `source` again before the report, and its award updates.

What the 341 pages say about the scale: every Site of the Day in 2026 scored between 7.17 and 8.11 overall,
and most sit low in that range (10th percentile 7.22, median 7.34, 90th 7.61). The three sites
first calibrated (7.25 to 7.51) sit in the crowded middle. The pool's winners span the whole range.

Most of these sites were awarded months ago and may have changed since. The report's "age of the capture"
line compares the gap on fresh and old captures; read the offsets with it.

### The panel run (Dec 9 2026)

Shot on Matt's Mac with `calibrate.mjs shoot` (main at 9fba008) and scored with
`calibrate.mjs critic --pack --passes 3 --parallel 4`: three fresh, blind critics per site, each working from
a critic pack, all on claude-opus-5-5. 142 passes took 78 minutes, 126 s each on average. Five more sites
were re-shot and scored the same day (15 passes in 11 minutes), after a network drop had cost them their
phone passes.

- **50 sites are scored** with three passes each: 29 winners with jury scores (9 Sites of the Month, 20 Sites
  of the Day) and 21 controls (11 Honorable Mentions, 10 unawarded nominees).
- **11 could not be shot:** bot checks on four (grids03.obys.agency, heronaiapp.com, cartier.com,
  web.meetcleo.com), a blank hero (jesperlandberg.com), no home-page report (studiors.be,
  dibjick-mediapuls.de), every page timing out (podium.global), the browser closing (shader.se), a domain
  that no longer resolves (nano-banana.io) and a crash in `shoot.mjs` (gather.ai).
- **6 were shot and scored, then left out,** because the frames showed something other than the site: a
  browser-not-supported wall (santionispirits.com), a loader that never finished (edolus.com,
  storytelling.noomoagency.com, thewatch.60fps.fr), a click-through gate (slv.vic.gov.au) and a START screen
  (planetono.space). The critics gave these 2.9 to 6.1 against jury scores of 7.17 to 8.09. `verify.mjs`
  passed all six at the time.

Three of the scored winners are one-screen sites where the crawl found no second page, or only a stub
(why.zero.university, the GQ & AP page on gq.com, bruno-simon.com). They are the three widest gaps in the
fit (1.48 to 1.71). The critic saw one screen of each; the jury used the whole experience.

### The re-shoot past start screens (Dec 9 2026)

The same day `shoot.mjs` learned to wait loaders out, press a start screen's one control and draw WebGL on
the Mac's graphics card (see the jury skill). Nine sites were shot again; five came through with the real
site on desktop and phone, and were scored by three blind critics each (15 passes, 9 minutes):

| Site | Critic before | Critic now | Jury | What had been in the frames |
|---|---|---|---|---|
| The Power of Storytelling (storytelling.noomoagency.com) | 4.05 | 7.1 | 7.87 | a loader that needs the graphics card |
| Planetoño (planetono.space) | 5.3 | 7.1 | 7.22 | a START screen |
| The Watch (thewatch.60fps.fr) | 6.0 | 6.8 | 7.59 | a loader that takes 10 to 20 s |
| Son Daven (sondaven.com) | 6.05 | 6.9 | 7.62 | a loader the script did not recognize, so one screen and no other page |
| Sleep Well Creative (sleep-well-creatives.com) | not scorable | 6.7 | 8.03 | a loader that ends on an "Enter Site" button |

Still out:

- **Phone hero still a loader** on the slowed-down phone, while desktop and the other phone sizes reach the
  site: edolus.com (15% after 90 s), slv.vic.gov.au (its "Enter" never shows) and the GQ & AP page (a
  progress bar the script does not recognize). `verify.mjs` warns on all three. GQ & AP keeps its earlier
  score from the one-screen capture.
- **santionispirits.com** opens on an age gate once it renders. That is the visitor's to answer, so it
  stays out, and `verify.mjs` says so.
- **bruno-simon.com** draws "click to start" inside its canvas, where the script cannot see it. Its score is
  from the world before that click.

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
Generated by `scripts/calibrate.mjs report --write` on 2026-12-09 from `calibration-runs.json`: 29 runs on Showpiece's scripts. Gap is jury minus critic, so a positive number is what the critic scored below the jury.

| Category | Mean gap | Min | Max | Runs |
|---|---|---|---|---|
| Overall | 0.79 | 0.12 | 1.71 | 29 |
| Design | 0.48 | -0.30 | 1.35 | 29 |
| Usability | 1.18 | 0.39 | 2.33 | 29 |
| Creativity | 0.86 | 0.28 | 1.68 | 29 |
| Content | 0.74 | -0.52 | 2.75 | 29 |

| Developer area | Mean gap | Min | Max | Runs |
|---|---|---|---|---|
| Anim | 1.64 | 0.30 | 3.60 | 29 |
| A11y | 3.24 | 1.00 | 4.20 | 29 |
| Resp | 1.87 | -0.20 | 3.40 | 29 |

**Jury estimate offset: +0.8** (the mean overall gap, to one decimal). Overall spread across runs: 1.59.

**Error on a site left out of the fit** (mean, in points): flat offset 0.29, a line per category 0.25, and 0.24 for answering the mean jury score whatever the critic said. Until a method beats that last number, the estimate says little about where a winner falls among winners, and it stays on the flat offset.

**Swing between blind passes on the same evidence:** 0.18 on average, 0.50 at most, over 50 sites.

**Age of the capture:** gap 0.43 on 7 sites scored within 35 days of the award, 0.91 on 22 scored later.

**Ranking:** 531 of 899 pairs of sites with different awards are in the right order (59%).

Scored by: claude-opus-5-5.

Ranking warnings (the critic ordered these against their awards; the 10 widest of 315, `report --json` lists all):
- Carter Ogunsola (Site of the Day) scored 7.2 from the critic, above GQ & AP The Extraordinary Lab (Site of the Month) at 6.15
- Carter Ogunsola (Site of the Day) scored 7.2 from the critic, above Why Zero (Site of the Month) at 6.25
- Extrafazant (Site of the Day) scored 7.1 from the critic, above GQ & AP The Extraordinary Lab (Site of the Month) at 6.15
- The Power of Storytelling (Site of the Day) scored 7.1 from the critic, above GQ & AP The Extraordinary Lab (Site of the Month) at 6.15
- Planetoño (Site of the Day) scored 7.1 from the critic, above GQ & AP The Extraordinary Lab (Site of the Month) at 6.15
- Kira Muratova's Vers Libre (Honorable Mention) scored 7.1 from the critic, above GQ & AP The Extraordinary Lab (Site of the Month) at 6.15
- Polpharma Biologics (Site of the Day) scored 7.05 from the critic, above GQ & AP The Extraordinary Lab (Site of the Month) at 6.15
- Santal (Site of the Day) scored 7 from the critic, above GQ & AP The Extraordinary Lab (Site of the Month) at 6.15
- Extrafazant (Site of the Day) scored 7.1 from the critic, above Why Zero (Site of the Month) at 6.25
- Astro (no award) scored 7 from the critic, above GQ & AP The Extraordinary Lab (Site of the Month) at 6.15
<!-- calibrate:end -->

## What the gap says

Numbers are from the block above (29 winners with jury scores, 21 controls, three blind passes each).

- **Overall: the critic runs 0.8 below the jury on average,** from 0.12 to 1.71 below. On the 26 winners
  with more than one screen captured it is 0.70, from 0.12 to 1.33.
- **Design is the closest category** (0.48 below), then Content (0.74), Creativity (0.86) and Usability
  (1.18). Usability was 1.92 below before the critic stopped reading the throttled phone's timings into it.
- **Developer areas the critic still scores: Animations 1.6 below, Responsive 1.9, Accessibility 3.2.**
  No offset is usable there. Semantics/SEO, WPO and Markup come from `dev.mjs` and are not compared.
- **The critic is steady.** Three blind passes on the same evidence differ by 0.18 on average, 0.5 at most.
- **Among winners, the estimate still adds nothing.** Leaving each site out of the fit in turn, the flat
  offset misses its jury score by 0.29 and a line per category by 0.25. Answering the mean jury score for
  every site misses by 0.24. On the 26 multi-screen winners the critic and the jury correlate at 0.33.
- **It tells winners from the rest only a little.** Mean critic overall: Sites of the Day 6.79, Sites of
  the Month 6.64 (6.83 without the three one-screen sites), Honorable Mentions 6.62, unawarded nominees
  6.47. A winner outscores a control outright in 403 of 609 pairs (66%), and ties in 33.
- **Old captures widen the gap.** 0.43 on the 7 sites scored within 35 days of their award, 0.91 on the 22
  scored later. Sites change after they win, so calibrate on recent awards.
- **What the critic is shown decides the worst misses.** Four sites whose frames had shown a loader, a
  start screen or a single screen went from 4.05 to 6.05 up to 6.8 to 7.1 once the capture got in, and a
  fifth became scorable. The five now sit 0.12 to 1.33 below the jury, like any other winner. The widest gaps left are the three one-screen sites: immersive
  pieces on a single canvas, which the jury tends to score highest and the crawl captures least. Next
  there: the slowed-down phone's first hero on slow loaders, and start prompts painted inside a canvas.
- **A constant offset per category would change nothing.** The overall is a weighted sum, so those offsets
  add up to the flat one. From 8 scored sites `calibrate.mjs` also fits a line per category, and uses it only
  if it beats both the flat offset and the mean-jury yardstick on sites left out. A line fitted on winners
  reads outside what it has seen on a weaker site, and with flat slopes it would answer about 7.4 for
  anything. Today it does not pass, so the estimate stays on the flat offset.

## Using it on a score card

- **Jury estimate = critic overall + 0.8** (`scripts/score.mjs --critic` does the sum from the runs file).
  Write it as "about 7.2", never with two decimals, and say it comes from 29 award winners scored on
  Dec 9 2026 and misses a winner's real score by about 0.3.
- Never name an award range. The offset is fitted on winners only, so it lifts every site into their range:
  at 7.2 and up sit 27 of the 29 winners and 16 of the 21 controls, 63% winners against 58% of the whole
  pool. (Counted from `calibration-runs.json`, 2026-12-25. Cards named a band until 0.4.0.)
- **Of the four criteria, Design carries most of the signal.** A winner outscores a control, ties counted
  half, 80% of the time on Design (95% interval 68 to 90), 68% on Creativity, 43% on Usability and 43% on
  Content, and 69% (55 to 83) overall. To compare two versions of a site, look at Design first.
- **8 is not a finish line.** None of the 150 passes gave 8 or more on all four criteria: the highest were
  Design 7.5, Usability 7, Creativity 8 and Content 8. So a build loop ends on the size of the last gain
  (`score.mjs --rounds`: under 0.2, or three rounds), not on a score. Both limits are Showpiece's own, set
  from the swing between passes above.
- **The brief has changed since these runs.** They were scored before the fatigue, lead and echo rules (#35),
  the frame count by page height and the line about page text. `score.mjs` says so on the card
  until the pool is scored again.
- For a site that opens on a start screen, a loader or one canvas, say that the critic saw little of it and
  that the estimate is likely low.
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
3. Score it. `node $SKILL/scripts/calibrate.mjs critic --passes 3 --parallel 4 --account <plan> --apply` runs three fresh,
   blind critics on every site the manifest marks shot, four at a time, through headless Claude Code
   (`claude -p`, so it needs a machine where Claude Code is signed in; a cloud session's container isn't).
   Each critic works inside the site's folder with a copy of the rubric and the same brief the skill uses,
   and can't see the runs file or this one. Passes are kept in `<host>/critics/` with their model, seconds
   and tokens, and reused until the evidence or the brief changes. `--pack` scores from a critic pack;
   `--apply` writes the passes into the runs file. Without the CLI, score each site with a fresh critic as
   in step 4 of the skill.

   **Every pass is billed to the login the `claude` CLI holds, which may not be the account you are working
   in.** A pool of 50 sites is about 150 passes and 300 million input tokens. The run prints that login's plan
   (from `claude auth status`; never its email or organization) and stops unless `--account` names the same
   plan, so run it once with `--dry-run`, ask the person whose machine it is whether that is the account to
   charge, and only then pass `--account`. To use another login and leave the first alone, they sign in to a
   separate profile (`CLAUDE_CONFIG_DIR=<folder> claude`, then `/login`) and the command runs with the same
   variable. The run stops asking as soon as the account refuses a pass. The Dec 9 2026 panel was charged to
   the wrong account because this check did not exist.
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
