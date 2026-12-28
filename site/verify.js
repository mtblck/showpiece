/** Showpiece's own browser check, run by `site-kit verify` after the ones every site gets. */

/** LOOP.start in src/data.js is 7.2 s. */
const FINISHED = 7

/** The run loop opens on its finished frame, so the first look is never four empty stations. */
export default async function loopOpens({ newContext, base, site, ok, skip, fail }) {
  const context = await newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  await page.goto(base + site.base, { waitUntil: 'networkidle' })
  const video = page.locator('video[loop]').first()
  await video.scrollIntoViewIfNeeded()
  await page.waitForTimeout(700)
  const { at, plays } = await video.evaluate((v) => ({ at: v.currentTime, plays: v.canPlayType('video/mp4; codecs="avc1.42E01E"') }))
  if (!plays) skip("this browser can't play MP4s, so where the loop opens isn't checked")
  else if (at < FINISHED) fail(`the run loop opens at ${at.toFixed(1)} s, not on its finished frame`)
  else ok('the run loop opens on its finished frame')
  await context.close()
}
