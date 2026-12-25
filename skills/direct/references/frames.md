# Style frames

One picture per concept, drawn before you pick, so the choice is made by looking. A sentence can sound original
and draw a page you've seen before; the frame shows it while changing course still costs minutes.

Why: designers who made several prototypes before getting feedback made better-performing and more varied
work than those who refined one [R15], and the model that wrote three concepts is a poor judge of its own.

## Make them

Copy `templates/frame.html` to `design/frames/a.html`, `b.html` and `c.html`, one per row of the Concepts
table. Each has two sections:

- **Hero** (`data-frame="hero"`): the first screen at full strength, caught at the signature's best moment.
- **Echo** (`data-frame="echo"`): one plain section from lower down (a list, a price table, a text block)
  that carries one small element of the idea on a quiet base. It shows whether the concept can calm down;
  one that needs full strength everywhere will be heavy.

Use the concept's own display face, palette, layout rule and signature element, the real headline and real
copy. Compose the phone as its own layout. Give the three the same care: a sketchy B next to a finished A is a
choice already made. About a hundred lines each is enough. It is a still, so no scripts and no motion, and
none of this code goes into the build.

Different means different: each concept has its own layout rule, signature, display face and ground. When two
share them, one of them isn't a concept yet.

## Shoot them

`node <skill>/scripts/frames.mjs <project dir>` (Playwright's Chromium) writes each frame at 1440 and 390 px, a
board of all three at each size, and every pair in both orders, to `design/frames/shots/`. It lists what is
missing and which concepts are too alike. Fix those and shoot again.

## Choose

Whoever wrote the concepts doesn't pick alone.

1. **The person is here:** show `board-desktop.png` and `board-phone.png` with one line per concept, say which
   you'd pick and why, and let them choose. Their choice wins over any score.
2. **Nobody to ask, and you can launch a subagent:** launch a fresh one per pair and per order (six looks for
   three concepts) with only the pair board and this brief: "Two directions for <subject, in one line, and its
   audience>. Which one is stronger, left or right? Judge the idea you can see, the composition, the type and
   whether it could belong to another brand. Answer left or right, then two sentences on why." Count wins. A
   pair that flips when the order flips is a tie, because judges like these can favor a side [R15].
3. **Neither:** pick from the boards yourself, before rereading the scores, and say in `DESIGN.md` that you did.

Write the result on the `Pick:` line: the letter, who chose, and the reason. The scores in the table still
matter for feasibility on each platform: a winner that can't be built on a phone goes back for a fix, not
around it. Keep the frames; `site` builds its hero from the winner.
