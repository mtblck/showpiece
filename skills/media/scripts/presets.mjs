// Output sizes and limits for social and store media, from the stores' own specifications (see
// references/research.md, "Store specifications", read 2026-12-07). Shared by render.mjs, conform.mjs and
// check-store.mjs. Zero dependencies.
//
// width x height are output pixels. `scene` is a CSS size to author a scene at, so render.mjs can scale it
// exactly. `dir` (a folder of files) or `file` (one file, any allowed extension) is where check-store.mjs
// looks under the store folder. `count` is [min, max] files in `dir`.

export const PRESETS = {
  'og': { width: 1200, height: 630, kind: 'still', scene: [600, 315], alpha: true, what: 'Open Graph and social preview image' },
  'app-store-iphone-6.9': { width: 1320, height: 2868, kind: 'still', scene: [440, 956], alpha: false, dir: 'app-store/iphone-6.9', count: [0, 10], landscape: true, what: 'App Store screenshot, iPhone with Dynamic Island, large display' },
  'app-store-iphone-6.3': { width: 1206, height: 2622, kind: 'still', scene: [402, 874], alpha: false, dir: 'app-store/iphone-6.3', count: [1, 10], landscape: true, what: 'App Store screenshot, iPhone with Dynamic Island, medium display (at least one is required)' },
  'app-store-ipad-13': { width: 2064, height: 2752, kind: 'still', scene: [1032, 1376], alpha: false, dir: 'app-store/ipad-13', count: [0, 10], landscape: true, what: 'App Store screenshot, iPad 13-inch display (required if the app runs on iPad)' },
  // Apple: previews may only use screen captures of the app (App Review Guidelines 2.3.4), so conform.mjs
  // makes these from a recording; render.mjs refuses them.
  'app-store-preview': { width: 886, height: 1920, kind: 'video', fps: 30, seconds: [15, 30], maxBytes: 500 * 1024 * 1024, dir: 'app-store/previews', count: [0, 3], landscape: true, what: 'App Store app preview, iPhone' },
  // Play takes any phone size with sides 320 to 3840 px and the long side at most 2.3 times the short one;
  // 1080 x 1920 is the size this skill makes. `promote` is how many at 1080 px or more Play wants to feature the app.
  'play-phone': { width: 1080, height: 1920, kind: 'still', scene: [360, 640], alpha: false, dir: 'play/phone', count: [2, 8], sides: [320, 3840], ratio: 2.3, promote: 4, maxBytes: 8 * 1024 * 1024, what: 'Google Play phone screenshot' },
  'play-feature': { width: 1024, height: 500, kind: 'still', scene: [512, 250], alpha: false, file: 'play/feature-graphic', what: 'Google Play feature graphic' },
  'play-icon': { width: 512, height: 512, kind: 'still', scene: [256, 256], alpha: true, png: true, file: 'play/icon', maxBytes: 1024 * 1024, what: 'Google Play app icon' },
}

// Does a w x h file fit the preset? Exact size (either orientation where the store takes landscape), or,
// for Play phone screenshots, any size inside Play's limits.
export function fits(preset, w, h) {
  if (preset.sides) {
    const [lo, hi] = preset.sides
    const short = Math.min(w, h), long = Math.max(w, h)
    return short >= lo && long <= hi && long <= short * preset.ratio
  }
  return (w === preset.width && h === preset.height) || (!!preset.landscape && w === preset.height && h === preset.width)
}
