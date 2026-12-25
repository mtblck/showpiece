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

### The 0.4.0 run (Dec 25 2026)

The rubric, the brief, the capture scripts and the model had all changed since the panel, so every site was
shot and scored again: the pool above, the 12 Sites of the Day of Dec 8 to 19, and the first six Honorable
Mentions in Awwwards' list from late November (every December one had also won Site of the Day; one of the six
turned out to be the Site of the Day of Nov 23). 82 sites, one blind critic each on claude-opus-5-6, from a
pack. One pass, because on the panel a single pass was within 0.06 of the median of three on average.

- **54 sites are scored:** 30 winners (9 captured within 35 days of their award) and 24 others.
- **20 were left out before any score,** from their frames: bot checks (grids03.obys.agency, heronaiapp.com,
  web.meetcleo.com, cartier.com), an age gate (santionispirits.com), blank or broken captures (jesperlandberg.com,
  herasymenkox.com, dibjick-mediapuls.de, studiors.be, nano-banana.io), and ten whose first screen, on the phone
  at least, showed only a loader, a "rotate" or start screen, or a paused deployment (podium.global,
  continuance.ai, no.merci-michel.com, edolus.com, gq.com, slv.vic.gov.au, bruno-simon.com, shader.se,
  why.zero.university, wherecolorsdream.art). Three of those ten had been the panel's widest gaps.
- **8 have no score:** seven critics ran out of room twice (#80) and a safeguard stopped one (zrk.technology).
  Four of the eight are recent winners, so the offset rests on 9 sites where it could have had 13.
- **A first round was thrown away.** Each critic had loaded the tool descriptions of every connector on the
  account, about 335,000 tokens, and scored from a summary of what it had read. Critics now start without
  connectors, and one that runs out of room fails instead of summarizing. The good round took 18 million
  tokens for 69 passes, against 85 million for the 62 thrown away.

**Side by side with anchor sites.** `evals/anchors.mjs` showed a critic each site next to four anchors (lamalama.com
and lpas.com, winners; gather.ai and letusibiza.com, others), picked by their place in the list before any score,
and asked which of each pair a jury would rate higher, in both orders. On the 50 sites with both measures (28 winners,
22 others):

| | A winner beats another site |
|---|---|
| Plain critic score | 80% |
| Side by side with the anchors | 86% |

The gain is 6 points, over the 5 set beforehand, but its 95% range is -2 to +15. The two orders gave the same
verdict 96% of the time. Neither method told the five November Honorable Mentions from the winners (plain 43%,
side by side 59%); without them the figures are 91% and 94%. Points per site are in `evals/anchors-2026-12-25.json`.
The score card doesn't use this yet (#79).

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
Generated by `scripts/calibrate.mjs report --write` on 2026-12-25 from `calibration-runs.json`: 30 runs on Showpiece's scripts. Gap is jury minus critic, so a positive number is what the critic scored below the jury.

| Category | Mean gap | Min | Max | Runs |
|---|---|---|---|---|
| Overall | 0.40 | -0.15 | 1.02 | 30 |
| Design | 0.12 | -0.58 | 0.96 | 30 |
| Usability | 0.80 | 0.23 | 1.36 | 30 |
| Creativity | 0.28 | -0.61 | 1.24 | 30 |
| Content | 0.56 | -0.34 | 1.90 | 30 |

| Developer area | Mean gap | Min | Max | Runs |
|---|---|---|---|---|
| Anim | 1.04 | -0.10 | 2.20 | 30 |
| A11y | 2.42 | 0.20 | 4.00 | 30 |
| Resp | 1.42 | -0.20 | 2.90 | 30 |

**Jury estimate offset: +0.2** (the mean overall gap on the 9 winners scored within 35 days of the award, to one decimal). Overall spread across runs: 1.17.

**Error on a site left out of the fit** (mean, in points): flat offset 0.16, a line per category 0.12, and 0.10 for answering the mean jury score whatever the critic said. Until a method beats that last number, the estimate says nothing a guess would not, and score cards leave it out.

**Age of the capture:** gap 0.21 on 9 sites scored within 35 days of the award, 0.48 on 21 scored later.

**Ranking:** 707 of 973 pairs of sites with different awards are in the right order (73%).

Scored by: claude-opus-5-6.

Ranking warnings (the critic ordered these against their awards; the 10 widest of 230, `report --json` lists all):
- HUMAN.md (Honorable Mention) scored 7.45 from the critic, above LPAS architecture studio (Site of the Day) at 6.5
- HUMAN.md (Honorable Mention) scored 7.45 from the critic, above Glitch&Grit (Site of the Day) at 6.65
- premotio (Site of the Day) scored 7.65 from the critic, above Lama Lama (Site of the Month) at 6.9
- OTTO — Vase U (III) (Honorable Mention) scored 7.25 from the critic, above LPAS architecture studio (Site of the Day) at 6.5
- HUMAN.md (Honorable Mention) scored 7.45 from the critic, above SSTR - Friction Reduction (Site of the Day) at 6.7
- HUMAN.md (Honorable Mention) scored 7.45 from the critic, above Fluid Glass (Site of the Day) at 6.75
- HUMAN.md (Honorable Mention) scored 7.45 from the critic, above Quynh Folio (Site of the Day) at 6.75
- premotio (Site of the Day) scored 7.65 from the critic, above ERA Residence (Site of the Month) at 7
- Ordix (Honorable Mention) scored 7.15 from the critic, above LPAS architecture studio (Site of the Day) at 6.5
- HUMAN.md (Honorable Mention) scored 7.45 from the critic, above Yucca Packaging (Site of the Day) at 6.8
<!-- calibrate:end -->

## What the gap says

Numbers are from the block above and the same runs file (30 winners with jury scores, 24 others, one blind pass each).

- **The critic runs 0.2 below the jury on fresh sites,** and 0.48 below on the 21 scored more than 35 days after
  their award. Sites change after they win, so once eight fresh winners are scored the offset comes from them alone.
- **It was 0.8 before.** The model, the brief, the capture and the sites all changed between the two runs, so
  this says nothing about which one moved it.
- **The estimate doesn't beat a guess.** Leaving each fresh winner out in turn, the offset misses its jury score by
  0.16 and a line per category by 0.12. Answering the average winner's score misses by 0.10: winners sit too close
  together. The rule set before the scores came in was to leave the estimate off the card in that case.
- **The critic tells winners from the rest better than it did.** A winner outscores another site 79% of the time,
  ties counted half (95% interval 67 to 91), against 69% on the panel. Mean overall: Sites of the Month 7.14,
  Sites of the Day 7.06, Honorable Mentions 6.82, unawarded nominees 6.51. The pools differ, so read the change
  with care.
- **Among winners it follows the jury loosely** (correlation 0.43 over 30).
- **Design is the closest category** (0.12 below over all winners), then Creativity (0.28), Content (0.56) and
  Usability (0.80). No offset is usable for the developer areas: Animations 1.0 below, Responsive 1.4,
  Accessibility 2.4. Semantics/SEO, WPO and Markup come from `dev.mjs` and are not compared.
- **Swing between passes** wasn't measured this time. On the panel, three passes on the same evidence differed by
  0.18 on average and 0.5 at most.

## Using it on a score card

- **While the estimate does no better than a guess, the card shows none.** `scripts/score.mjs --critic` works that
  out from the runs file and prints the reason in its place. If a later run changes that, it prints the estimate
  again: write it as "about 7.2", never with two decimals, with its error.
- **Never name an award or an award range.**
- **Of the four criteria, Design and Creativity carry the signal.** A winner outscores another site, ties counted
  half, 81% of the time on Design (95% interval 70 to 90), 73% on Creativity (60 to 85), 63% on Usability and 53%
  on Content. To compare two versions of a site, look at Design first.
- **8 is not a finish line.** None of these 54 passes, or the 150 before them, gave 8 or more on all four criteria.
  The highest here were Design 8, Usability 7, Creativity 8.5 and Content 8. So a build loop ends on the size of the
  last gain (`score.mjs --rounds`: under 0.2, or three rounds), not on a score. Both limits are Showpiece's own,
  set from the swing between passes above.
- For a site that opens on a start screen, a loader or one canvas, say that the critic saw little of it.
- Leave the critic's own scores and fix list as they are. The fixes are real even where a jury would
  forgive them, and the strict scale is what makes the list useful.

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
3. Score it. `node $SKILL/scripts/calibrate.mjs critic --passes 1 --parallel 4 --account <plan> --apply` runs one fresh,
   blind critic on every site the manifest marks shot, four at a time, through headless Claude Code
   (`claude -p`, so it needs a machine where Claude Code is signed in; a cloud session's container isn't).
   Each critic works inside the site's folder with a copy of the rubric and the same brief the skill uses,
   and can't see the runs file or this one. Passes are kept in `<host>/critics/` with their model, seconds
   and tokens, and reused until the evidence or the brief changes. `--pack` scores from a critic pack;
   `--apply` writes the passes into the runs file. Without the CLI, score each site with a fresh critic as
   in step 4 of the skill.

   **Every pass is billed to the login the `claude` CLI holds, which may not be the account you are working
   in.** A pool of 50 sites with one pass each took 18 million input tokens on Dec 25 2026. The run prints that login's plan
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
