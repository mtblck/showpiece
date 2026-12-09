# Slack Water: design

Tokens: `design/tokens.json`

## Brief

- Subject: Slack Water, a tide app for cold-water swimmers on the Maine coast
- Audience: swimmers who check the water before dawn, on a phone, often with wet hands
- Job: tell them in one glance whether the next hour is a good swim, then bring them back daily
- Platforms: mobile web, iOS, Android
- Assets given: none
- Constraints: none
- Field: tide and surf forecasts for cold-water swimmers (Awwwards: sports)
- Offer: a free app with a small paid tier for more stations
- Compared with: the NOAA tides page, Surfline, Magicseaweed's old tide charts
- Tone: calm, exact, early
- Must keep: none

## Precedents

| Site | Pool | What it does | What visitors get from it |
|---|---|---|---|
| NOAA Tides & Currents | competitor | white tables and a line chart, station picker first | the next high and low, by station |
| Surfline | competitor | dark UI, camera stills, a colored rating per spot | whether to go now, in one color |
| A 2026 sports SOTD | award | full-bleed photography, huge condensed type, scroll chapters | a mood, then the product |

Keep: the next high and low and the station name above the fold; times in the local clock.

Break: dark dashboards with colored ratings; the field's stock wave photos.

## Assumptions

- The tide data comes from NOAA stations; the app shows the nearest one.

## Concepts

| | Territory | Idea | Anchor | Signature | O | F | Fe | P |
|---|---|---|---|---|---|---|---|---|
| A | Material | The screen is a tide gauge: the waterline is the UI | swimmers read a tide staff on the pier | the waterline rises and falls with the real tide | 4 | 5 | 4 | 2 |
| B | Process | A swim log written like a ship's logbook | swimmers keep logs | entries ink in as you swim | 3 | 3 | 4 | 3 |
| C | Formal | One number, huge: minutes to slack water | the name is the moment | the number counts down | 3 | 4 | 5 | 3 |

Pick: A, because the waterline is the answer to the job and needs no explanation.

## Concept card

- Idea: the screen is a tide staff, and the waterline is where the tide is now
- Anchor: the painted tide staff on the town pier that swimmers check
- Metaphor: a tide gauge
- Signature: the waterline rises and falls across the whole viewport as you scrub through the day
- Signature on touch: drag the waterline with a thumb to scrub the day; a light tick at each slack
- Emotion: calm, cold, certain
- Motion verb: rise and settle like water
- Screenshot: the waterline cutting the hour numerals at slack water

## Carries

| Section or screen | How the concept shows up | Through | Weight |
|---|---|---|---|
| Today (first screen) | the waterline crosses the whole screen at the current height | layout, motion | lead |
| Week ahead | each day is a narrow staff with that day's high and low marked | component | lead |
| Swim times | safe windows read as the band between two waterlines | layout, copy | echo |

## System

### Palette

| Role | Light | Dark | From |
|---|---|---|---|
| ground | #f4f4f2 | #0e0e0d | fog |

Modes: both, because swimmers open it before dawn.

### Type

Switzer for everything.

### Grid and rhythm

- Web: 4 columns on phones.
- Native: 20 pt margin.

### Shape

Controls are pills; everything else is square.

### Motion

- Verb in practice: things rise from below and settle without bounce.

## Platforms

### Mobile web

The waterline fills the viewport; the hour scale sits on the left edge.

### iOS

Tab bar with Today and Log; the waterline sits under the large title.

### Android

Navigation bar with the same two destinations; predictive back reveals the previous day.

## Composition

## Genericness test

A generic model would ship a weather-card dashboard with a wave icon and a blue gradient. This
draws the tide as a line across the screen and uses no wave imagery at all.

## Decisions
