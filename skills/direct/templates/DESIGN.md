# {{Name}}: design

<!-- Written by the direct skill. Every later pass (site, app, media, jury) reads this file
     first. Replace every {{...}}; delete these comments. check-design.mjs checks the result. -->

Tokens: `design/tokens.json`

## Brief

- Subject: {{who or what this is for, in one line}}
- Audience: {{who visits or installs it, and what they already know}}
- Job: {{what it must get them to do: hire, book, buy, sign up, return daily}}
- Platforms: {{desktop web, mobile web, iOS, Android: the ones in scope}}
- Assets given: {{logos, photos, copy, fonts, existing app or site; or "none"}}
- Constraints: {{stack, deadline, brand rules, languages; or "none"}}
- Field: {{the business space in a visitor's words, and the closest Awwwards category}}
- Offer: {{what they sell or do, its price point or scale}}
- Compared with: {{two to four sites a visitor would weigh this one against}}
- Tone: {{three words from their own copy}}
- Must keep: {{logo, brand color, known typeface, product names; or "none"}}

## Assumptions

<!-- Every fact you inferred or invented. Each invented one is also marked
     `placeholder: true` in the content file and listed in the final message. -->

- {{assumption}}

## Precedents

<!-- references/precedents.md: three to five sites in the same business space, from the award
     category and from real competitors, each read with extract.mjs. -->

| Site | Pool | What it does | What visitors get from it |
|---|---|---|---|
| {{name and URL}} | {{award, competitor or theirs}} | {{theme, type, imagery, structure, signature}} | {{the job it answers first}} |

Keep: {{what the field agrees on that serves the visitor: information and its order}}

Break: {{the field's habits the concept leaves behind: usually looks}}

## Concepts

| | Territory | Idea | Anchor | Signature | O | F | Fe | P |
|---|---|---|---|---|---|---|---|---|
| A | {{name, material, place, process or formal system}} | {{one sentence}} | {{the fact it depends on}} | {{the one moment}} | | | | |
| B | | | | | | | | |
| C | | | | | | | | |

Scores 1 to 5: originality, fit, feasibility on every named platform, portability (lower is better).

Frames: `design/frames/` (references/frames.md)

Pick: {{letter}}, chosen by {{the person, a fresh critic, or you}} from the frames, because {{one line}}. Borrowed from a runner-up: {{detail, or "nothing"}}.

## Concept card

- Idea: {{one sentence a stranger understands}}
- Anchor: {{the specific fact about this subject the concept depends on}}
- Metaphor: {{the world the design borrows its rules from}}
- Signature: {{the one moment, on a large screen with a pointer}}
- Signature on touch: {{the same moment designed for a thumb: tap, drag, tilt, scroll, long press}}
- Emotion: {{what the first 3 seconds should feel like}}
- Motion verb: {{how things move here, e.g. "settle like paper"}}
- Screenshot: {{the frame someone would share}}

## Carries

<!-- Every section and screen in Composition, and how the concept shows up there. A concept that
only lives in the hero is a style; a concept at full strength in every section is heavy and reads
as one frame repeated. Weight each row: lead (the first screen and one to three set pieces, built
around the idea) or echo (a quieter section carrying one small element of it: a caption style, a
mark, a rule, a motion). Palette and type don't count: they carry the system, not the idea. The
site and app skills build from this map, and the jury's coverage table checks it. -->

| Section or screen | How the concept shows up | Through | Weight |
|---|---|---|---|
| {{first screen}} | {{the signature}} | {{layout, component, motion, copy or image}} | lead |
| {{section or screen 2}} | {{one small element of the idea}} | {{...}} | echo |
| {{set piece}} | {{its own full move from the same idea}} | {{...}} | lead |
| {{section or screen 4}} | {{...}} | {{...}} | echo |

## System

### Palette

| Role | Light | Dark | From |
|---|---|---|---|
| ground | | | {{where in the concept's world this color comes from}} |
| ink | | | |
| muted | | | |
| line | | | |
| accent | | | |
| onAccent | | | |

Modes: {{light only | dark only | both, and why}}

### Type

| Role | Family | Weights | Source and license |
|---|---|---|---|
| display | | | |
| text | | | |

Scale: {{phone size to desktop size per step; iOS text style each one tracks}}

### Grid and rhythm

- Web: {{columns, gutter, outer margin at 390 px and 1440 px, alignment rule}}
- Native: {{screen margin, content width on tablets, list row rhythm}}
- Section rhythm: {{how spacing varies between sections or screens}}

### Shape

{{One radius rule.}}

### Motion

- Verb in practice: {{what the motion verb means for enter, exit, press, and between screens}}
- Curves: {{which ease or spring goes where}}
- Idle: {{what keeps moving at rest, or "still, on purpose"}}
- Reduced motion: {{what replaces each moving thing}}
- Haptics (native): {{which moments get which feedback, or "none"}}

## Platforms

### Desktop web

{{Layout families per section, navigation, the signature with a pointer.}}

### Mobile web

{{The phone composition at 360 to 390 px, navigation, the touch signature, what changes from desktop.}}

### iOS

{{Navigation pattern (tab bar, stack, sheets), where the brand shows and where the system leads, the touch signature, Dynamic Type at the largest size.}}

### Android

{{Navigation pattern (navigation bar, rail, top app bar), predictive back, the touch signature, font scale at 200%.}}

## Composition

Wireframes: `design/wireframes.html`

<!-- Grey boxes for every row of the Carries map, from templates/wireframes.html (references/wireframes.md).
     Note here what the wireframe review changed, and any frame kept quiet on purpose. -->

## Genericness test

{{What a generic model would have produced for this brief, and what you changed so this isn't it.}}

## Decisions

<!-- Anything a later pass might "fix" by mistake: a still page, a default used on purpose and why. -->
