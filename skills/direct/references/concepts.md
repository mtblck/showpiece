# Concepts: finding an idea that can't be moved

The method here (territories, anchor, swap test, scoring) is adapted from /awwwards in
juliobsz/skills (MIT, see NOTICE). The examples and the touch and native parts are new.

A concept is a **rule system borrowed from a world**. "Minimal dark app with smooth animations"
is a style. "The screen is a tide staff, and the waterline is where the tide is now" is a
concept: it decides the layout (a scale up one edge, a line across), the motion (rise and
settle), the type (gauge numerals), the interaction (drag the waterline) and the copy (heights,
not percentages).

Test: you can derive at least four design decisions from the sentence. If you can't, it's a style.

## Five territories

Write one concept from each of three different territories.

1. **Name and identity.** What the name means, sounds like, or looks like as letterforms.
   A pun only if it's elegant.
2. **The material of the work.** What the subject handles every day: a baker's flour, proofing
   times and scoring patterns; a lawyer's clauses and redlines; an app's own core object (a
   balance, a route, a streak).
3. **Place and culture.** Local signage, materials, climate, transit, street furniture.
   Specific, never a flag or a postcard.
4. **Process.** How the work actually happens: sketch to final, a checklist, a ritual, a season.
   The product performs the process.
5. **A formal system.** One strict rule taken to the end: one typeface at one size, everything
   on a 3 by 3 grid, the whole app as one continuous scroll.

## Method

1. Write three concepts, one sentence each, from three territories.
2. For each, list the layout rule, motion verb, type voice, palette source, signature moment
   (pointer and touch) and the frame someone would screenshot.
3. Write the **anchor**: the specific fact about this subject the concept depends on. Then the
   swap test: put another subject in the sentence. If it still works, it's a style, and
   portability is 4 or 5.
4. Score 1 to 5: originality, fit, feasibility on **every named platform**, and portability
   (lower is better). A concept that only works with a pointer, or only in WebGL, scores low on
   feasibility when phones or native apps are in scope.
5. Draw all three (`frames.md`) and choose from the pictures. The totals break a tie and rule out what a
   platform can't do. A runner-up can lend one detail (the 404, an empty state, the app icon),
   never the structure.
6. Kill a concept whose only expression is the hero or the onboarding. It has to reach the
   footer, the settings screen, the empty state and the 404.

## Worked examples (the method, not ideas to reuse)

Never reuse these ideas, even adapted. If one of your concepts resembles one, replace it with
one built on your own subject's anchor.

### "a site and iPhone app for Rye & Rise, a sourdough bakery in Portland"

| | Idea | Anchor | Signature (pointer / touch) | O/F/Fe/P |
|---|---|---|---|---|
| A. Material | The day's bake as a proofing chart: loaves rise on the page as the morning goes on | the bakery posts its bake schedule daily | scroll raises the dough line / on the app, the line rises in real time to the next bake, and a long press shows when it's out of the oven | 4 / 5 / 4 / 2 |
| B. Process | Every page is scored like a loaf: one cut line divides each layout | bakers score each loaf by hand | the cut draws itself across the hero / the same cut follows the thumb on a swipe between days | 4 / 4 / 4 / 3 |
| C. Place | The menu is set like the city's old cast-iron storefront signs | the shop sits in a historic cast-iron block | letters cast in on load / identical on touch | 3 / 3 / 5 / 3 |

Pick A: it answers the customer's real question (what's ready, and when) on both platforms, and
the app's live version is a reason to install it. B lends the 404: a loaf with one clean cut and
nothing behind it.

### "Slack Water, a tide app for cold-water swimmers"

| | Idea | Anchor | Signature (touch) | O/F/Fe/P |
|---|---|---|---|---|
| A. Material | The screen is a tide staff; the waterline is the tide now | swimmers check the painted staff on the pier | drag the waterline to scrub the day, with a light haptic tick at each slack | 4 / 5 / 4 / 2 |
| B. Process | A swim log set like a ship's logbook | swimmers keep logs | entries ink in after each swim | 3 / 3 / 4 / 3 |
| C. Formal | One huge number: minutes to slack water | the name is the moment | the number counts down and the screen calms at zero | 3 / 4 / 5 / 3 |

Pick A. On the web it becomes a scroll-driven waterline; on iOS and Android, a drag with haptic
detents, and the waterline sits under the system's large title, not instead of it.

## Signature moments

Pick one. Each needs a pointer version and a touch version in the concept card.

| Moment | Pointer (desktop web) | Touch (mobile web, iOS, Android) |
|---|---|---|
| Shared element | a thumbnail grows into the case-study hero | the same, with the platform's zoom or shared-element transition and its back gesture |
| Scrubbed time or state | scroll drives light, color, time or a chapter | drag or scroll drives it; haptic detents at meaningful values in apps |
| Kinetic type | letters stretch or rearrange with scroll or pointer | driven by scroll, tilt, or the system text size itself |
| Index with preview | hovering a list item floats its image | tap and hold previews (context menu on iOS, long press on Android); on the web, the image sits inline |
| Pinned transformation | one object changes across pinned chapters | the same object across a paged or snapping scroll |
| Direct manipulation | drag a canvas of work | the same with momentum and rubber-banding the platform already provides |
| Live state | a generative system seeded by time or place | a widget, Live Activity or notification that carries the idea outside the app |

## Quality bar

- Specific: it names a real thing from the subject's world.
- Generative: it decides layout, motion, type, color, copy and details.
- Restrained: one signature; everything else serves it.
- Legible: a visitor gets it in 10 seconds without explanation.
- Portable across platforms, not across subjects: it works on every platform in the brief, and
  on no other subject.
- Honest: no fake data or credentials to make it work.
