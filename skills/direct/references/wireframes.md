# Wireframes

Grey boxes for every section or screen in the Carries map, made and reviewed after the concept card and before
the system and the build. They answer one question while it's still cheap to change the answer: does the
structure carry the idea, or will color, type and motion be asked to rescue it?

Why a step of its own: problems found in a low-fidelity layout are largely the same ones a finished build shows
[R13], and the jury's critic holds Creativity at 7 when under 70% of frames carry the concept. A missing carrier
or a repeated layout costs minutes in grey and a full QA pass after the build.

## Make them

Copy `templates/wireframes.html` to `design/wireframes.html` (or write a `Wireframes:` line in `DESIGN.md` with
another path inside the project). One `<section>` per row of the Carries map, in reading order:

| Attribute | What it holds |
|---|---|
| `data-section` | the name, as in the Carries map |
| `data-family` | the layout family from `site/references/layout.md` for the web; the screen pattern for apps (list, detail, sheet, onboarding) |
| `data-carrier` | how the concept shows up there in grey: a layout, a component, a motion path drawn as an arrow, a copy device |
| `data-weight` | `lead` or `echo`, as in the Carries map. Draw a lead section around its carrier; draw an echo as a plain section with the one small element boxed in |
| `data-page` | web only: the page the section is on, so each family is used once per page. Leave it off app screens |
| `data-phone` | web only: the 390 px composition in words. The CSS under the template's `@media` makes it real |

Inside each section:

- The real headline and real copy at its real length. A headline that wraps to four lines at 390 px is a
  finding, and lorem ipsum hides it.
- Grey boxes on the real grid (12 columns at 1440 px, 4 at 390 px) for images, media and components. Write in
  each box what goes there and what it does.
- The signature as a box with an arrow or a short note for its motion, at both widths. The touch version is
  drawn, not implied.
- No color, fonts, images or animation. If a section needs one of those to make sense, it doesn't carry yet.

For apps, draw each screen at 390 px with the platform's own navigation as boxes (tab bar, large title, sheet
grabber), so the concept is seen living inside it, not over it.

## Check them

`check-design.mjs` fails when the file is missing, a Carries row has no wireframe, a section has no family or
carrier, a web section has no phone composition, a layout family repeats on one page, or a template placeholder
is left. It warns when a wireframed section is missing from the Carries map.

## Review them

Shoot them: `node <skill>/scripts/wireframes.mjs <project dir>` (Playwright's Chromium). It writes the labeled
full pages (`desktop.png`, `phone.png`) and one unlabeled crop per section at each width
(`desktop-01-hero.png`, `phone-01-hero.png` and so on) to `design/wireframes/`.

Give the unlabeled crops to a fresh subagent if you can launch one, with only this brief and the one-line idea
from the concept card. No `DESIGN.md`, no labels and no opinion: the boxes have to show the carrier on their
own. Otherwise review them yourself, crops first, before rereading the Carries map. For each frame:

1. **Where does the eye land first?** Is that the most important thing in the section?
2. **Does it carry the idea?** Say what in the grey boxes carries it, or "nothing". A carrier that only exists
   in the label doesn't count.
3. **Is it a different composition from its neighbors?** Two frames that would read the same in a thumbnail
   are one frame used twice.
4. **Phone:** is it composed for a thumb, or the desktop squeezed? Is the main action in reach?
5. **Copy:** does the real headline fit, and does the copy carry anything the boxes don't?

Then one line for the page: does the sequence build, and where does it sag?

Fix every frame marked "nothing" or "same as its neighbor" in the wireframes and the Carries map, and shoot
again. Write anything you kept on purpose (a quiet section, a repeated pattern in an app) under "Decisions" in
`DESIGN.md`. Then move on to the system.

## After the build

The wireframes stay in `design/`. `site` and `app` build each section from its frame. When the build drifts
from a frame for a good reason, change the wireframe and the Carries map to match, so the next pass reads the
plan that was built.
