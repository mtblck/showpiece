# Does a change make better sites?

The unit tests show that the scripts work. They can't show that a new version of a skill makes better
designs than the old one. This folder does that comparison: the same five briefs, built by both versions,
judged side by side by someone who isn't told which is which.

Running it costs real model time: ten full builds, on the account your `claude` command is signed in to. Do it
before a release that changes how `direct` or `site` design, not on every pull request. One brief from each
version is enough to see whether a change does anything at all.

## 1. Build

`briefs.json` has the five briefs. Don't edit one between the two versions. For each version of the plugin, in
an empty folder per brief:

```bash
git worktree add /tmp/before v0.3.0        # the version to compare against
cd /tmp/eval/before/bakery && claude --plugin-dir /tmp/before
# paste the brief, and add: "Build it. Decide everything yourself; I won't answer questions."
```

Use the same model and effort for both, and write them down. No help during a build.

## 2. Shoot

Both versions' sites with the same, newest `shoot.mjs`, into `<version>/<brief>/`:

```bash
node skills/jury/scripts/shoot.mjs http://127.0.0.1:4400/ --crawl --out /tmp/eval/shots/before/bakery
```

## 3. Compare, blind

```bash
node evals/compare.mjs sheets /tmp/eval/shots/before /tmp/eval/shots/after --out /tmp/eval/sheets
```

It makes two sheets per brief, the second with the sides swapped, and writes which side is which to
`/tmp/eval/sheets-key.json`, outside the folder the judge sees. Show each sheet to a person, or to a fresh
subagent per sheet with only the sheet, the brief's text and this: "Two sites made from the same brief. Which
is stronger, left or right? Judge the idea you can see, the composition, the type, and whether it does the
brief's job. Answer left or right, then two sentences on why." Save the answers as
`{ "bakery-1": "left", "bakery-2": "right" }`.

```bash
node evals/compare.mjs tally /tmp/eval/answers.json /tmp/eval/sheets-key.json
```

A brief counts for a version only when both sheets agree. When the answer follows the side and not the site,
it's a tie.

## Reading the result

Five briefs is a small sample: 5 to 0 happens by luck about once in 16 tries, 4 to 1 often. Treat it as a check
against making things worse, and read the reasons. The builds also differ from run to run, so repeat a brief
before you trust a surprise.

## Side by side with known sites

`anchors.mjs` asks another question: does judging a site next to four known sites tell award winners from the rest
better than a plain critic score? It reads a calibration folder (`calibrate.mjs shoot`, then `critic --pack`), and
every pass is billed to the account your `claude` command is signed in to. `plan` names the anchors and asks nothing.

```bash
node evals/anchors.mjs plan .jury/calibration
node evals/anchors.mjs run .jury/calibration --account <plan> --model <id>
node evals/anchors.mjs report .jury/calibration
```

The Dec 25 2026 run's points per site are in `anchors-2026-12-25.json`, and what they say is in
[calibration.md](../skills/jury/references/calibration.md).
