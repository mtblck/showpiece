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

## Earlier runs (the original author's, Oct 15 2026)

Scored by the author of /jury (juliobsz/skills) with its own scripts, a week after each award.

| Site of the Day | | Overall | Design | Usability | Creativity | Content |
|---|---|---|---|---|---|---|
| Maria Vasilyeva portfolio, Oct 9 2026 (mariavasilyeva.com) | jury | 7.28 | 7.31 | 7.02 | 7.56 | 7.33 |
| | critic | 6.15 | 6.5 | 5.0 | 7.0 | 6.5 |
| LPAS architecture studio, Oct 10 2026 (lpas.com) | jury | 7.24 | 7.19 | 7.19 | 7.31 | 7.50 |
| | critic | 6.10 | 6.5 | 5.5 | 6.5 | 5.5 |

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
- **The band can't come from the offset alone.** Clinia, an Honorable Mention, scored 6.4 from the critic,
  above Santal's 5.8, a Site of the Day. With three runs and a 0.8 spread, the estimate places a site near
  the bands, not inside one.

## Using it on a score card

- **Jury estimate = critic overall + 1.0.** Write it as "about 7.2", never with two decimals, and say it
  comes from three sites, all of them winners.
- Give the band as a range with that caveat: Honorable Mention from 6.5, recent Sites of the Day 7.2 to 7.6,
  and an estimate within about 0.4 of a line could fall on either side.
- Leave the critic's own scores and fix list as they are. The fixes are real even where a jury would
  forgive them, and the strict scale is what makes the list useful.
- Don't estimate jury scores for the developer areas.

## Adding a run

1. Pick a Site of the Day from one to four weeks ago, so the live site is the one the jury scored. Its
   awwwards.com page lists the jury scores; write them here, never anywhere the critic reads. Honorable
   Mentions have no published jury scores, so they can't be calibration runs.
2. Run /jury on it as usual, one fresh critic. A full crawl took 7 to 33 minutes a site on a Mac.
3. Add both rows to the Showpiece runs, then recompute the offset from those runs.
