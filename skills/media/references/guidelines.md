# Media guidelines

Rules for a site's loops and stills, its social preview, and an app's App Store and Google Play graphics, with
the evidence in `research.md`. Adapted from mtblck/front-door's media skill (MIT), which made README media.

## 1. What to make

- **For a site:** the hero (a loop or a still, as `DESIGN.md` calls for), one loop per section whose claim is
  an action or a change, and the social preview. A section whose claim is a fact (a price, a list, a quote)
  needs no loop. Count the claims, not a target: two good loops beat seven thin ones.
- **For an app:** App Store screenshots (at least one at the iPhone medium-display size, 1206 by 2622, and
  up to 10 per size), Google Play phone screenshots (2 to 8, and at least 4 at 1080 px or more if the app is
  to be featured), the Play feature graphic (1024 by 500) and Play icon (512 by 512), and, if the person
  wants one, an App Store app preview made from a screen recording. Play's preview is a YouTube link, so
  hand the person the file to upload there.
- **The social preview** (1200 by 630): the site skill's `og.mjs` shoots the built hero; a drawn card goes
  through `render.mjs --preset og`.

## 1a. Judge what's there, don't count it

A site or store page that already has pictures still gets a recommendation. In review, list the claims (the
sections' headings, the store screenshots' captions) and the picture that shows each one, then sort the gaps:

- **A picture that doesn't show its claim:** a stock photo, a logo, a screen of another feature, motion that
  is only idle (a drifting gradient) under a claim about a change. Replace it with one that shows the claim.
- **A still where the claim is an action:** dragging, scanning, a setting switched, input turned into
  output. A loop shows it happening.
- **Store screenshots that aren't the app in use:** a title card, a login screen or a splash screen as a
  screenshot breaks Apple's guideline 2.3.3, and Play asks for the actual in-app experience. Replace them.

## 2. Pick the path for each picture

| The subject | Path | Tool |
| --- | --- | --- |
| Has a screen: the site, a web app, the app in a simulator or emulator | Capture | `capture.mjs` (web), the platform's screen recorder (native) |
| Happens out of sight: sync, a server step, an idea | Explainer | `render.mjs` |
| A store screenshot | A real screen, framed by a caption scene | `templates/store-screen.html` + `render.mjs --preset` |
| An App Store app preview | A screen recording only (guideline 2.3.4) | `conform.mjs` |

## 3. Rules for every loop

- **One claim, 3 to 8 seconds, under 10.** Show the action and the result, hold the result about a second,
  then loop. End where it started, so the loop has no jump.
- **On a site, ship MP4, not GIF.** The same 1600 by 900 scene came out five to seven times smaller as MP4
  (`research.md`). Use `<video autoplay muted loop playsinline poster="…">`; `--poster` writes the poster.
  GIF is for places that can't play video (a README, an email).
- **A way to stop it.** A loop that plays on its own for more than five seconds next to other content needs
  a pause control (WCAG 2.2.2). Under `prefers-reduced-motion: reduce`, don't autoplay: show the poster.
- **The first frame stands alone,** because the poster and reduced-motion visitors see it: the subject and
  any caption are on screen at 0 s.
- **Say what happens** in the text beside it or an `aria-label` on the player: "Dragging a card to Done moves
  it and updates the count", not "demo". A purely decorative loop gets `aria-hidden="true"`.
- **Real words only.** Every label, number and line of output on screen comes from the product or a real
  run. Stand-in shapes are fine; invented results, users or reviews are not.
- **Keep the source.** Each scene and shot list sits in the project's `media/` folder (outputs go where the
  site serves them, store graphics in `store/`), so it can be rendered again when the product changes.
- **Size:** under 1 MB for a section loop is a good target on a phone connection; shorten or crop before
  dropping resolution. Render at 2x so it stays sharp.

## 4. Capture a site

- **Run it locally.** Start the site the way the project says (`npm run dev`, or `serve.mjs` on a build) and capture `localhost`. An outside URL works
  only where the environment's network allows it.
- **A shot list, not a screen recording.** `shots.json` names each shot, where it starts, the setup that
  isn't part of the story (sign in with test data, dismiss a banner), the steps that are, and what to crop to.
  The steps use selectors, so a re-run after a UI change still works.
- **Seed real-looking data** from the project's fixtures or seed script. Never a real person's data, and never
  real credentials.
- **Sign in with a test account.** Pages behind a login need a session: a Playwright storage state file
  (`"storageState"`), a cookie file (`"cookies"`), or `"login"` steps that run once before the shots and are
  never recorded. Passwords come from environment variables (`"env": "DEMO_PASSWORD"`), never from
  `shots.json`. Storage state and cookie files hold live sessions: keep them out of git (Playwright's
  authentication guide says the same).
- **Wait for the page, not the clock.** A fixed `wait` that is long enough on one machine catches a spinner
  on another. Wait on what the next frame needs: `until` a selector appears after a click, `gone` for a
  spinner, `idle` for the network, `waitForText` for a message. Mouse steps already wait for their element to
  be visible, the way Playwright's own actions do. Keep `wait` for pacing, so the eye can follow.
- **Show the keys.** A shortcut is invisible in a recording, so each `press` puts a badge with its keys at the
  bottom of the window (`"showKeys": false` turns it off). Write `Mod+K` for Ctrl on Windows and Linux and ⌘ on
  a Mac.
- **Blur what's private in every frame.** `"redact": ["email", "token"]` blurs emails, API keys, access
  tokens, JWTs and long hex ids wherever they appear as text or in an input; `"mask"` blurs whatever a CSS
  selector matches (avatars, account names, addresses). Redaction can't know a name or a street, so mask those,
  and still look at the frames before they go in a commit.
- **Crop to the part that matters,** with a little padding. A full 1280-wide window shrunk to 880 is hard to
  read.
- **Light theme by default**; `"theme": "dark"` for a dark-first site. Make both (`"variants": ["light",
  "dark"]`) when the site has both modes, and serve each to the visitors whose system asks for it (a
  `<source media="(prefers-color-scheme: dark)">` per video, or a class on the player). A `phone` variant
  (393 by 852, mobile viewport, touch) is for the mobile layout: a section loop the mobile visitor sees at
  phone width should be recorded at phone width, not shrunk from desktop.
- **A failed shot says why.** `capture.mjs` keeps going, then lists each failure with the step, the reason
  and a screenshot of the page as it gave up (the target outlined in red if it's there) in
  `capture-report.md` next to `shots.json`. Read the screenshot before changing the selector. The report and
  the `.failed.png` files are scratch: don't commit them.

### Shot lists

```json
{
  "url": "http://localhost:5173",
  "viewport": { "width": 1280, "height": 800 },
  "scale": 2,
  "theme": "light",
  "login": [
    { "goto": "/login" },
    { "type": "input[name=email]", "text": "demo@example.com" },
    { "type": "input[name=password]", "env": "DEMO_PASSWORD" },
    { "click": "button[type=submit]", "until": "nav" }
  ],
  "redact": ["email", "token"],
  "variants": ["light", "dark"],
  "shots": [
    {
      "name": "add-item",
      "alt": "Typing a task and pressing Add puts it at the top of the list",
      "start": "/",
      "setup": [{ "click": "text=Accept cookies" }],
      "crop": "main",
      "steps": [
        { "type": "input[name=title]", "text": "Water the plants" },
        { "click": "button:has-text('Add')", "until": "li:has-text('Water the plants')", "wait": 400 }
      ],
      "hold": 1500
    }
  ]
}
```

**The list:** `url`; `viewport` (default 1280 by 800); `scale` (2); `fps` (25); `theme` (`light` or `dark`);
`width` (the widest the GIF gets, 1600); `timeout` (how long a step waits, in ms, default 10000);
`storageState` and `cookies` (paths next to `shots.json`); `login` (steps, run once in their own window);
`mask` and `redact`; `showKeys`; `variants`; `shots`. Keys that start with `$` or `_` are notes.

**A shot:** `name`; `alt`; `out` (default `<name>.gif`, next to `shots.json`); `start` (a path); `setup`
(steps before recording); `steps`; `crop` (a selector or `{ "x", "y", "width", "height" }`, measured at
the end of the shot) and `pad` (16); `lead` (ms before the first step, 600) and `hold` (ms after the last,
1500); `width`; `mask` and `redact` (added to the list's); `variants` (replaces the list's); `theme` and
`viewport`.

**A step** has one action, and any step can add `wait` (ms after it), `until` (a selector to wait for after
it, or `"idle"`) and `timeout`:

| Action | Does |
| --- | --- |
| `goto` | Opens a path and waits for the network to settle |
| `click`, `hover` | Moves the drawn cursor to the element (waiting for it to be visible), then clicks or rests |
| `type` + `text` or `env` | Clicks the field and types, at `delay` ms a key (55) |
| `press` | A key or shortcut: `Enter`, `Escape`, `Mod+K`, `Shift+Tab` |
| `scroll` | Wheels by that many pixels where the mouse is |
| `scrollTo` | Scrolls smoothly until the element is in view, at `block` (`center`) |
| `drag` + `dx`, `dy` | Presses on the element and moves it over `steps` mouse moves (30) |
| `fill` + `value` or `env` | Sets an input's value without typing, such as a color picker |
| `select` + `value` or `label` | Picks an option in a `<select>` |
| `waitFor`, `gone` | Waits until the element is visible, or hidden |
| `waitForText`, `waitForUrl` | Waits for text on the page, or for the address to contain a string |
| `idle` (`true`) | Waits until no request has been open for half a second |
| `wait` alone | A pause |

**Variants:** `light`, `dark`, `phone` (393 by 852), `tablet` (820 by 1180) and `desktop`, joined with a hyphen
to combine (`phone-dark`), or `{ "name", "theme", "viewport", "scale", "isMobile" }`. Each variant writes
`<name>-<variant>.gif`. `--variant <name>` records one.

`capture.mjs --check` reads the list and reports every unknown key and bad value, without opening a browser;
the full run checks it the same way first.

## 5. Explainer scenes

- **Start from `templates/scene.html`.** One HTML file per feature, 800 by 450 CSS pixels, animated only with
  `@keyframes` or `element.animate()` so `render.mjs` can step it.
- **Draw the real thing, simplified.** A screen is a rounded card with grey bars for text; a terminal is a
  dark panel with the real command and its real output; a phone is a tall card with the app's real layout in
  blocks. Keep the shapes, drop the detail.
- **One beat at a time.** Each change gets its own delay, about 0.4 s apart, so the eye can follow it: the
  scan line passes, a finding pops up beside the line it found, the output line appears, the fix lands.
- **Give each loop its own layout.** Loops on one page that share a layout read as the same GIF at a
  glance, and visitors skip the rest. Pick a different composition for each feature, for example: one big
  document with notes in its margin; a page in two columns with an arrow between them; a grid of tiles
  filling in with a progress bar; a left-to-right pipeline; a full-width terminal; a before and after.
  Vary the background too (the paper color, white, the brand color, dark). Keep the caption, fonts and
  palette the same, so they still read as one set.
- **The art direction, not decoration.** Colors, fonts, radii and motion from `DESIGN.md` and the tokens
  `tokens.mjs` generates (link the generated CSS, or copy its values). The accent marks the one thing to look
  at in each beat; easing and durations come from the motion tokens.
- **A caption on top** where the scene stands alone (a social card, a store screenshot), in the site's own
  words: what it does and, in the accent, the point. One line, and
  a shorter second line under it if needed.
- **Fonts next to the scene** in `fonts/` with their license, so it renders the same offline and in CI.

## 6. Store graphics

- **The app in use.** Each screenshot is a real screen of the app, from the Simulator
  (`xcrun simctl io booted screenshot`) or an emulator (`adb exec-out screencap -p`), with test data. Apple
  (2.3.3) rules out title art, login and splash screens; Play wants the actual in-app experience.
- **A caption, a screen, nothing else.** Start from `templates/store-screen.html`: a short caption in the
  site's voice over the screen. Keep the caption block under a fifth of the image (Play's limit for text
  overlays) and leave out calls to action ("Download now"), rankings, awards and prices, which Play forbids.
  No hands, no store badges; no device frame on the feature graphic.
- **Exact sizes, no alpha.** `render.mjs --preset <name>` renders a scene at the store's pixel size and
  flattens the alpha channel both stores reject. The scene's `<meta name="scene">` must have the preset's
  shape (`presets.mjs` gives a CSS size for each).
- **The first three carry the app.** Apple shows the first one to three screenshots in search results when
  there's no app preview, so they hold the main claims; the rest go deeper. The captions read as a sequence,
  the screens differ.
- **App previews:** record 15 to 30 seconds of the app itself, then `conform.mjs` fits it to 886 by 1920 (or
  1920 by 886), 30 fps, H.264, with the stereo AAC track Apple asks for (silent if the recording has none).
  Text overlays and narration are allowed; drawn footage is not (2.3.4).
- **Feature graphic:** keep the logo, name and main UI away from the edges, and avoid pure white, black or
  dark grey backgrounds, which blend into Play's page.
- **Folder:** `store/app-store/{iphone-6.9,iphone-6.3,ipad-13,previews}/` and
  `store/play/{phone/,feature-graphic.png,icon.png}`, each scene next to what it made. Uploading is the
  person's to do; Claude hands over the folder and the checker's report.

## 7. Check

Run `scripts/check-store.mjs store` and fix every `error` and `warn`. Then look at it: open every still, and
for a loop the first frame, the result frame and the last frame. Read every word on screen against the
product.
