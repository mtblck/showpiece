# Media research

Evidence behind `guidelines.md`. Read it when you need to justify a choice. The capture, rendering and
redaction notes are carried over from mtblck/front-door's media skill, where they were measured; the README
sample behind that skill isn't repeated here, since Showpiece makes media for sites and stores.

## Store specifications (read 2026-12-07)

- **App Store screenshots** ([Screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications)):
  "At least one screenshot for iPhone with Dynamic Island (medium display)", which is 1206 by 2622 (or 2622
  by 1206); 1320 by 2868 is the large display; 2064 by 2752 is the 13-inch iPad, required if the app runs on
  iPad. App Store Connect scales the largest size down "if your app's user interface is consistent across
  multiple device sizes". "At least one screenshot and … up to 10 screenshots per device size", `.jpeg`,
  `.jpg` or `.png`; "Images can't include alpha channels or transparencies."
- **App Store app previews** ([App preview specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/app-preview-specifications)):
  15 to 30 seconds, up to 500 MB, `.mov`, `.m4v` or `.mp4` in H.264, "Progressive, up to High Profile Level
  4.0", target 10 to 12 Mbps, at most 30 frames per second; audio "Stereo, Codec: 256kbps AAC, Sample Rate:
  44.1kHz or 48kHz". The accepted size for every current iPhone is 886 by 1920 portrait or 1920 by 886
  landscape, whatever the device's own resolution. Up to 3 per size.
- **App Review Guidelines** ([read 2026-12-07](https://developer.apple.com/app-store/review/guidelines/)):
  2.3.3, "Screenshots should show the app in use, and not merely the title art, login page, or splash
  screen. They may also include text and image overlays"; 2.3.4, "previews may only use video screen captures
  of the app itself … You can add narration and video or textual overlays".
- **Search results** ([Product page](https://developer.apple.com/app-store/product-page/)): "the first one
  to three images will appear in search results when no app preview is available, so make sure these
  highlight the essence of your app."
- **Google Play** ([Add preview assets](https://support.google.com/googleplay/android-developer/answer/9866151),
  read through a fetch tool on 2026-12-07, since the sandbox can't reach support.google.com directly): phone
  screenshots "between 2 and 8 … PNG or JPEG, up to 8 MB each, with each side between 320 px and 3,840 px",
  the long side at most 2.3 times the short one, JPEG or 24-bit PNG with no alpha, and at least 4 at 1080 px
  or more to be eligible for promotion. Feature graphic 1024 by 500, no alpha, key elements away from the
  edges, no pure white, black or dark grey, no device imagery or store badges. Icon 512 by 512, 32-bit PNG,
  at most 1024 KB. Preview video: a YouTube URL. Content: "Screenshots must demonstrate the actual in-app or
  in-game experience"; no rankings, accolades or awards; no calls to action such as "Download now"; text
  overlays no more than 20% of the image; no people or fingers tapping the device unless use is off-device.

## Loops on a site

- **Pause, stop, hide.** WCAG 2.2 success criterion 2.2.2: "For any moving, blinking or scrolling information
  that (1) starts automatically, (2) lasts more than five seconds, and (3) is presented in parallel with
  other content, there is a mechanism for the user to pause, stop, or hide it", unless the motion is
  essential ([Understanding 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html), read
  through a fetch tool on 2026-12-07; w3.org is blocked from the sandbox).
- **MP4 against GIF, measured in Claude's cloud sandbox (2026-12-07).** Two of front-door's explainer scenes
  at 1600 by 900, 25 fps, rendered by `render.mjs --mp4`: 6 s came to 996 KB as GIF and 187 KB as MP4; 6.4 s
  to 869 KB and 132 KB. MP4 is the format for a site; GIF stays for places that can't play video.
- **App preview encoding, measured the same day.** `conform.mjs` on an 18 s, 60 fps, 1206 by 2622 test
  recording wrote 886 by 1920, H.264 High at level 4.0, 30 fps, with a 2-channel 48 kHz AAC track, which
  `check-store.mjs` reads back from the file's boxes.

## Rendering, measured in Claude's cloud sandbox (2026-12-06)

- Playwright's Chromium and FFmpeg 6.1 are installed; gifski is not.
- Stepping a scene's animations frame by frame and screenshotting each frame: 150 frames (6 s at 25 fps,
  1600 by 900) in about 5 s.
- A flat 6 s explainer at 1600 by 900 came to 850 KB as a GIF with a per-clip palette and no dithering, and
  4.2 MB as a lossy animated WebP, so GIF is the default for drawn scenes.
- Chromium's screencast paints at 1x whatever the device scale factor, so `capture.mjs` takes scaled
  screenshots in a loop instead: about 20 frames a second for an 800 by 500 page at 2x.
- The sandbox's network policy blocks most outside sites (a live product site returned 403), so capture runs
  against the project started on localhost, or a host the environment allows.

## Capturing a running app (Playwright's docs, read 2026-12-06)

- **Wait on conditions.** Playwright "auto-waits for all the relevant checks to pass and only then performs
  the requested action": visible, stable and receiving events before a click or hover
  ([Auto-waiting](https://playwright.dev/docs/actionability)). `capture.mjs` moves a drawn cursor with
  `mouse.move` rather than `locator.click`, so it waits for visibility itself before each mouse step.
- **Network idle** is "no network connections for at least 500 ms", and Playwright only applies it to a page
  load ([Page](https://playwright.dev/docs/api/class-page), `waitUntil`). Requests a click starts later aren't
  covered, so `capture.mjs` counts requests in flight itself and uses the same 500 ms.
- **Saved sign-ins.** "The browser state file may contain sensitive cookies and headers that could be used to
  impersonate you or your test account. We strongly discourage checking them into private or public
  repositories." ([Authentication](https://playwright.dev/docs/auth))
- **Shortcuts.** Playwright's `ControlOrMeta` is Ctrl on Windows and Linux and Meta (⌘) on macOS
  ([Keyboard](https://playwright.dev/docs/api/class-keyboard)); `Mod` in a shot list maps to it.

## Redaction, measured in Claude's cloud sandbox (2026-12-06)

- A `backdrop-filter: blur()` box drawn over private text came out unblurred in some frames of Chromium's
  `Page.captureScreenshot` (the text was readable under a grey tint), so `capture.mjs` doesn't use overlays.
- A CSS custom highlight (`::highlight()` with transparent text and a blurred `text-shadow`) over each match,
  and `filter: blur()` on masked elements, were blurred in every frame checked, in light and dark. The test
  app's API key in near-black text had no pixel darker than 194 of 255 once redacted, against 27 without (the test asserts over 100 and under 80).
