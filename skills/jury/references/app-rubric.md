# The app rubric

How `jury` scores a native or Expo app. There is no public weighted score for apps the way there is for
websites, so the categories follow the Apple Design Awards' published criteria [A6 in
`../../app/references/research.md`] and the floors follow Apple's and Android's own guidelines [R4 to R6 in
`direct`, A1]. Every score is an estimate, and these skills aren't affiliated with Apple or Google.

## Evidence

`shoot-app.mjs` writes `.jury/app-<id>/` with each screen in light, dark, light at the largest text size,
dark at the largest text size, and on Android with animations removed, plus `shots.json`. With `--motion`,
each screen's first four seconds from launch become a strip of 12 timed frames (`<platform>-<screen>-motion.png`,
picked where the screen changes most). With `--flows`, each scripted flow leaves one shot per step
(`<platform>-flow-<name>-NN.png`) and a strip of the whole flow (`<platform>-flow-<name>-motion.png`); the
times and how much changed are in `shots.json` `strips`. Add by hand: on iOS, the signature moment with
Reduce Motion on (simctl has no switch for it). Read `check-app.mjs`'s report if you have the source.

## Categories (1 to 10, with evidence from named shots)

| Category | Weight | What earns an 8 |
| --- | --- | --- |
| Visuals | 30% | A distinctive, cohesive look that couldn't be another brand's: type, color and imagery from one idea, every screen composed, dark mode designed rather than inverted ("skillfully drawn interfaces … a distinctive and cohesive theme" [A6]). |
| Interaction | 25% | Feels native on each platform: its own navigation, back behavior and controls; motion that answers a finger and can be interrupted; no dead taps ("effortless controls that are perfectly tailored to their platform" [A6]). |
| Inclusivity | 25% | Holds up at the largest text size and font scale 2.0, every control labeled, contrast in both modes, a calm Reduce Motion version that keeps the meaning [A6, R4 to R6, A1]. |
| Delight | 10% | The signature moment lands, and states between screens are designed: loading, empty, error, success. |
| Content | 10% | Real, specific copy and sample data; nothing that reads as placeholder. |

## Floors

Whatever the rest scores, cap the result at 6 if any of these holds, and list it first in the fixes:

- Text clips, overlaps or truncates its meaning at the largest size, or text doesn't scale at all.
- A control without a label, or a target under 44 pt (iOS) or 48 dp (Android) with no padded hit area.
- Text contrast under 4.5:1 (3:1 for large text) in either mode.
- A dark mode that's missing or only partly themed.
- Navigation that fights the platform: a custom back button on Android, no swipe-back on iOS.

## Critic's self-test

1. Open the light launch shot. Does the first screen say what the app is and what to do?
2. Flip to dark, then to the largest text. Same app, still designed?
3. Follow the deep-linked screens in order. Is each state designed, and does each lead somewhere?
4. Read the motion strips frame by frame, with their times: does each tap answer at once, does the
   transition carry you from one screen to the next, and does it finish? Then the reduced recording: does
   the calm version keep the meaning?
5. Walk each flow's shots in order. Does every step show where you are and what happened?
5. Would the screens survive having the logo removed? If they could be any brand's, Visuals is a 6.

## The card

`.jury/app-<id>/scorecard.md`: the five scores with evidence, the weighted estimate, the floors hit, and a
ranked fix list (each fix names the shot, the problem and the change).
