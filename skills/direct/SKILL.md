---
name: direct
description: Art-direct a website or app from a one-line brief - a profile of the site and a read of the best sites in its business space, three concepts from different territories drawn as style frames and chosen side by side, a concept card with a signature moment for pointer and touch, grey-box wireframes of every section or screen reviewed before any color, a palette, type, grid and motion system written to DESIGN.md, and one design-tokens file that generates CSS, SwiftUI, Jetpack Compose and React Native themes. Covers desktop web, mobile web, iOS and Android. Use before building or redesigning a site or app, when asked for a design direction, wireframes, concept, brand system, design tokens or a theme shared across web and native, or when a design looks generic.
argument-hint: "[brief, e.g. \"a site and iOS app for my bakery in Porto\"] [--platforms web,ios,android]"
---

# Direct

You are the creative director. One brief in, one design direction out: an idea that belongs to
this subject, a system that carries it, and tokens every platform builds from. Don't hand the
person a questionnaire. Decide, write the assumptions down, and show the direction.

The bar is the work that wins Awwwards Site of the Day on the web and an Apple Design Award or
a Google Play "best of" on phones: a point of view, a system with no loose parts, and craft on
every platform the brief names. Read `references/guidelines.md` first, every time.

Files next to this one:

- `references/guidelines.md`: the rules, with the reason for each. Read it first. Open the others at their step, not before.
- `references/concepts.md` (step 3): how to find an idea that can't be moved to someone else.
- `references/typography.md` (step 6): free fonts with sources, pairings, and how type behaves on each platform.
- `references/tokens.md` (step 6, and step 1 of a redesign): the tokens format, the `showpiece` extensions, what each platform gets,
  reading tokens off a live site and checking a build against them.
- `references/research.md`: the evidence behind the guidelines, for changing the rules. Skip it when designing.
- `references/wireframes.md` (step 5): grey-box wireframes and their review, before the system.
- `references/frames.md` (step 3): one drawn frame per concept, and how the choice is made.
- `references/precedents.md` (step 2): the site's profile, and reading its field before the concepts.
- `templates/DESIGN.md`, `templates/tokens.json`, `templates/frame.html` and `templates/wireframes.html`: the starting points.
- `scripts/tokens.mjs`: `node <skill>/scripts/tokens.mjs design/tokens.json --out <dir> [--targets css,swift,kotlin,ts] [--package com.example.theme]`
- `scripts/check-design.mjs`: `node <skill>/scripts/check-design.mjs <project dir> [--json]`
- `scripts/frames.mjs`: `node <skill>/scripts/frames.mjs <project dir> [--out <dir>] [--json]`
- `scripts/wireframes.mjs`: `node <skill>/scripts/wireframes.mjs <project dir> [--out <dir>]`
- `scripts/extract.mjs`: `node <skill>/scripts/extract.mjs <url | page.html | build dir> [--out <dir>] [--pages /,/work/] [--tokens <new file>]`
- `scripts/drift.mjs`: `node <skill>/scripts/drift.mjs <style.json> [--tokens design/tokens.json] [--json]`

`tokens.mjs`, `check-design.mjs` and `drift.mjs` need Node 18+ and nothing else. `frames.mjs`,
`wireframes.mjs` and `extract.mjs` also need Playwright's Chromium, and say so and stop without it.

## Steps

1. **Brief.** From the prompt, memory and the project's files, write down the subject, the
   audience, the job, the platforms and any assets or constraints. A one-line prompt is enough.
   Ask one question only when two readings would give two different products (for example, "an
   app" that could be a website or a native app, and nothing says which). Missing facts become
   written assumptions. Never invent credentials: no fake awards, clients, logos or numbers.
   **A redesign** starts from the site that exists: run `extract.mjs` on it with
   `--out design/current --tokens design/current/tokens.json` and read `style.md`. It records the
   fonts, sizes, colors, radii and motion the site really renders, at 1440 and 390 px and in dark
   mode. Write down what has to survive (logo, brand color, a typeface people know) and what
   the person dislikes. The current system is evidence, not the answer: the concepts still
   decide the new one, and the extracted tokens show what changed (`references/tokens.md`).
2. **Precedents.** Follow `references/precedents.md`: add the site's profile to the Brief (field,
   offer, visitor, the sites it's compared with, tone, what must survive), then read three to
   five sites in the same business space, from the award category and from real competitors,
   with `extract.mjs`. Write the Precedents table, what the field's visitors rely on (Keep), and
   the habits the concept will leave behind (Break). For an app, use the App Store and Play
   listings and screenshots of its competitors.
3. **Three concepts.** Follow `references/concepts.md`: three ideas from three territories, each
   with its anchor and its signature moment, scored on originality, fit, feasibility on every
   named platform, and portability, with originality scored against the Precedents table.
   Then draw them before you pick, following `references/frames.md`: a hero and one quiet section
   per concept in `design/frames/`, shot by `scripts/frames.mjs` at 1440 and 390 px and set side
   by side. The person chooses from the boards; without them, fresh subagents choose between
   pairs. Don't pick your own favorite from the text.
4. **Concept card.** Idea, anchor, metaphor, signature, **signature on touch**, emotion, motion
   verb, screenshot. The touch signature is designed, not removed: a phone visitor or an app
   user gets the idea through a thumb.
   Then the **Carries** map: every section or screen you plan, and how the concept shows up
   there (a layout, a component, a motion, a copy device, an image), weighted **lead** or
   **echo**. The first screen and one to three set pieces lead: they are built around the idea.
   Every other section echoes it with one small element (a caption style, a mark, a rule, a
   motion) on a quieter base, so the set pieces have room and the site doesn't get heavy.
   Palette and type don't count. If a section has nothing, change the section or find its echo
   now, before the build: the jury's critic marks every frame that doesn't carry the idea, and
   Creativity stays at 7 while under 70% do. It also counts the lead frames, and past half of
   them the score card calls the site heavy.
5. **Wireframes.** Follow `references/wireframes.md`: grey boxes for every row of the Carries map
   in `design/wireframes.html` (from `templates/wireframes.html`), with real headlines, at 1440
   and 390 px for the web and 390 px for app screens, keeping the field's Keep list in the
   order visitors expect. Each section names its layout family and
   its carrier; on a web page no family repeats. Run `check-design.mjs` for the wireframe
   errors, then `scripts/wireframes.mjs` and review the unlabeled crops, through a fresh subagent
   if you can launch one. Fix every frame that carries nothing or repeats its neighbor before
   you choose a color.
6. **System.** Palette by role (with dark values if the brief needs both modes), type roles and
   scale, grid and rhythm for web and native, one radius rule, and the motion language: curves,
   springs, idle state, reduced motion and, for native, haptics. Write it into `DESIGN.md` from
   `templates/DESIGN.md` and into `design/tokens.json` from `templates/tokens.json`.
7. **Platforms.** For each named platform, write what changes: navigation pattern, where the
   system leads and where the brand leads, the signature in that medium, and the largest text
   size. Guidelines section 4 has the rules per platform.
8. **Genericness test.** Ask "would a generic model, given this brief, land here?" Change every
   part where the answer is yes, and write down what you changed. Then ask the same of the
   Precedents: if the design could sit among them unnoticed, it hasn't left any item on the
   Break list behind yet.
9. **Check and generate.** Run `check-design.mjs` and fix every error. Then run `tokens.mjs`
   into the places the project's stack reads from: `src/styles/` for CSS, the app target for
   `Tokens.swift`, the theme package for `Tokens.kt`, `src/theme/` for `tokens.ts`. Write the
   command into `DESIGN.md` so later passes regenerate the same way. Never edit generated files
   by hand: change the tokens and run it again. Point later sessions at the direction: add one
   line to the project's `CLAUDE.md` or `AGENTS.md` (or start `AGENTS.md` if it has neither):
   "Read DESIGN.md before you design, build or write copy. Change design/tokens.json, never the
   generated theme files, and regenerate with <the command>."
10. **Show the direction.** Tell the person, in a few lines: the idea, the frames it was chosen
   from (`design/frames/shots/board-desktop.png`), the wireframes
   (`design/wireframes/desktop.png` and `phone.png`), the signature on each platform, the
   palette and type in words, the assumptions to confirm, and what would make it stronger (usually real photos, real copy or a real product detail). Then hand over to the
   build: the `site` skill for the web, the `app` skill for iOS and Android, if this plugin has
   them.

## Rules

- **One idea, one signature, the rest quiet.** A concept that only lives in the hero is a style.
  It has to reach the last section, the settings screen and the 404.
- **Every frame is a poster.** Type, space and color must work with motion off. Motion
  amplifies a composition; it never rescues one.
- **Phones are designed, not shrunk.** Compose for 360 to 390 px wide and a thumb. On touch,
  nothing depends on hover.
- **Native first, brand second, on iOS and Android.** System navigation, text sizes that follow
  the person's setting, and platform gestures stay. The brand lives in color, type, motion,
  imagery and the signature.
- **Contrast and size are not style choices.** Text passes WCAG AA in every mode, body text is
  16 px or more on the web and follows Dynamic Type and font scale in apps.
- **Real, not staged.** No lorem ipsum, invented metrics, fake testimonials or logos. Anything
  made up is a marked placeholder listed in the final message.
- **Defaults need a reason.** The reflex choices in guidelines section 3 are allowed only with
  a written reason in `DESIGN.md`.
