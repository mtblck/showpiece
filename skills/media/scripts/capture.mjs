#!/usr/bin/env node
// Records features of a running app as GIFs: plays each shot's steps in Chromium and keeps the frames it paints.
// A drawn cursor follows the mouse and rings on each click, and a badge shows each key press, so clicks and
// shortcuts read in the recording. Steps wait for what they act on; masks and redaction blur private data in
// every frame; each shot can be recorded in several variants (light, dark, phone); a failed shot leaves a
// screenshot and a line in capture-report.md.
// Usage: node capture.mjs <shots.json> [--url URL] [--only name] [--variant name] [--mp4] [--check]
// shots.json and its format are in references/guidelines.md ("Shot lists"). Writes each shot's GIF next to
// shots.json unless the shot names `out`. Needs Playwright's Chromium and FFmpeg (not with --check).

import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, dirname, relative } from 'node:path'
import { needFfmpeg, loadPlaywright, encodeGif, encodeMp4, parseArgs } from './lib.mjs'
import { validateList, expandVariants, outName, redactSources, keyCombo, keyLabel, describeStep, reportMarkdown } from './shots.mjs'

const USAGE = 'Usage: node capture.mjs <shots.json> [--url URL] [--only name] [--variant name] [--mp4] [--check]'
const args = parseArgs(process.argv.slice(2), ['--url', '--only', '--variant'])
const listFile = args._[0]
if (!listFile || !existsSync(listFile)) {
  console.error(USAGE)
  process.exit(2)
}
let list
try {
  list = JSON.parse(readFileSync(listFile, 'utf8'))
} catch (e) {
  console.error(`${listFile} is not valid JSON: ${e.message}`)
  process.exit(2)
}
const problems = validateList(list)
if (problems.length) {
  console.error(`${listFile} has ${problems.length} problem${problems.length > 1 ? 's' : ''}:\n${problems.map((p) => `  ${p}`).join('\n')}`)
  process.exit(2)
}
const base = args.url ?? list.url
if (!base) {
  console.error('No URL: set "url" in shots.json or pass --url')
  process.exit(2)
}
const here = dirname(resolve(listFile))
const fromList = (p) => resolve(here, p)
for (const k of ['storageState', 'cookies']) {
  if (list[k] && !existsSync(fromList(list[k]))) {
    console.error(`"${k}": ${list[k]} not found next to ${listFile}`)
    process.exit(2)
  }
}
if (args.check) {
  const n = list.shots.reduce((sum, s) => sum + expandVariants(list, s).length, 0)
  console.log(`${listFile}: ${list.shots.length} shot${list.shots.length > 1 ? 's' : ''}, ${n} recording${n > 1 ? 's' : ''}, no problems`)
  process.exit(0)
}
const fps = list.fps ?? 25
const timeout = list.timeout ?? 10000
const showKeys = list.showKeys ?? true
needFfmpeg()
const { chromium } = await loadPlaywright()

// Drawn in the page so it is in every frame and looks the same on every machine. Pointer events, not mouse
// events: an app that calls preventDefault on pointerdown (drag handles, canvases) suppresses the mouse ones.
const CURSOR = `(() => {
  const add = () => {
    const c = document.createElement('div')
    c.id = '__fd_cursor'
    c.style.cssText = 'position:fixed;left:-40px;top:-40px;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:rgba(20,20,20,.55);border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35);z-index:2147483647;pointer-events:none;transition:transform .12s'
    document.documentElement.appendChild(c)
    addEventListener('pointermove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px' }, true)
    addEventListener('pointerdown', (e) => {
      c.style.transform = 'scale(.75)'
      const r = document.createElement('div')
      r.style.cssText = 'position:fixed;left:' + e.clientX + 'px;top:' + e.clientY + 'px;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:3px solid rgba(20,20,20,.45);z-index:2147483646;pointer-events:none'
      document.documentElement.appendChild(r)
      r.animate([{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(1.2)', opacity: 0 }], { duration: 450, easing: 'ease-out' }).onfinish = () => r.remove()
    }, true)
    addEventListener('pointerup', () => { c.style.transform = '' }, true)
  }
  if (document.documentElement) add(); else addEventListener('DOMContentLoaded', add)
})()`

// A badge at the bottom of the window naming the keys of each press, since a shortcut is invisible otherwise.
const KEYS = `window.__fdKeys = (label) => {
  const b = document.createElement('div')
  b.textContent = label
  b.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);padding:8px 16px;border-radius:10px;background:rgba(20,20,20,.82);color:#fff;font:600 20px/1.2 ui-sans-serif,system-ui,sans-serif;letter-spacing:.04em;box-shadow:0 4px 16px rgba(0,0,0,.3);z-index:2147483647;pointer-events:none'
  document.documentElement.appendChild(b)
  b.animate([{ opacity: 0, transform: 'translateX(-50%) translateY(6px)' }, { opacity: 1, transform: 'translateX(-50%)' }], { duration: 120, fill: 'forwards' })
  setTimeout(() => b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }).onfinish = () => b.remove(), 900)
}`

// Blurs every element matching a mask selector (a CSS filter on it) and every stretch of text matching a
// redaction pattern (a CSS highlight that makes the glyphs transparent and leaves only a blurred shadow), and
// input values that match. No text node is rewritten (that breaks React and friends), and the matches are found
// again before every frame is taken, so nothing private reaches a frame, even as the page changes.
const MASK = (selectors, sources) => `(() => {
  const selectors = ${JSON.stringify(selectors)}
  const res = ${JSON.stringify(sources)}.map((s) => new RegExp(s, 'g'))
  const css = (selectors.length ? selectors.join(',') + '{filter:blur(10px)!important}' : '') +
    '[data-fd-redact]{filter:blur(6px)!important}' +
    '::highlight(fd-redact){color:transparent;text-shadow:0 0 9px rgba(128,128,128,.95);background-color:rgba(128,128,128,.18)}'
  let style
  const hl = typeof Highlight === 'function' && CSS.highlights ? new Highlight() : null
  if (hl) CSS.highlights.set('fd-redact', hl)
  window.__fdMask = () => {
    if (!document.documentElement) return 0
    if (!style || !style.isConnected) {
      style = document.createElement('style')
      style.id = '__fd_mask'
      style.textContent = css
      ;(document.head || document.documentElement).appendChild(style)
    }
    if (!res.length || !document.body) return 0
    let n = 0
    hl?.clear()
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (t) => {
      const p = t.parentElement
      return !p || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(p.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    } })
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      for (const re of res) {
        re.lastIndex = 0
        for (let m = re.exec(t.data); m; m = re.exec(t.data)) {
          if (!m[0]) { re.lastIndex++; continue }
          const range = new StaticRange({ startContainer: t, startOffset: m.index, endContainer: t, endOffset: m.index + m[0].length })
          if (hl) hl.add(range)
          else t.parentElement.setAttribute('data-fd-redact', '')
          n++
        }
      }
    }
    for (const el of document.querySelectorAll('input, textarea')) {
      if (el.type === 'password' || el.type === 'hidden') continue
      const hit = res.some((re) => { re.lastIndex = 0; return re.test(el.value) })
      if (hit !== el.hasAttribute('data-fd-redact')) hit ? el.setAttribute('data-fd-redact', '') : el.removeAttribute('data-fd-redact')
      if (hit) n++
    }
    return n
  }
  const loop = () => { try { window.__fdMask() } catch {} requestAnimationFrame(loop) }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', loop); else loop()
})()`

// Counts requests in flight, so a step can wait until the network has been quiet for half a second. Playwright's
// own networkidle only covers a page load, not the requests a click starts afterwards.
function trackNetwork(page) {
  let inFlight = 0
  let last = Date.now()
  const done = () => { inFlight = Math.max(0, inFlight - 1); last = Date.now() }
  page.on('request', () => { inFlight++; last = Date.now() })
  page.on('requestfinished', done)
  page.on('requestfailed', done)
  return async (limit = timeout) => {
    const until = Date.now() + limit
    while (Date.now() < until) {
      if (inFlight === 0 && Date.now() - last >= 500) return
      await new Promise((r) => setTimeout(r, 50))
    }
    throw new Error(`The network didn't go quiet in ${limit / 1000} s (${inFlight} request${inFlight === 1 ? '' : 's'} still open)`)
  }
}

// Why a selector didn't work, in words: nothing matches, or it matches but is hidden.
async function diagnose(page, selector) {
  try {
    const loc = page.locator(selector)
    const n = await loc.count()
    if (!n) return `no element matches "${selector}"`
    return (await loc.first().isVisible()) ? `"${selector}" is on the page` : `"${selector}" matches ${n} element${n > 1 ? 's' : ''}, none visible`
  } catch (e) {
    return `"${selector}" is not a valid selector (${e.message.split('\n')[0]})`
  }
}

const targetOf = (s) => s.click ?? s.hover ?? s.type ?? s.drag ?? s.fill ?? s.select ?? s.scrollTo ?? s.waitFor ?? s.gone

// Waits for the element to be visible, then returns its center. Off-window elements fail with a hint, since
// moving the mouse there would show nothing.
async function center(page, selector, ms, viewport) {
  const loc = page.locator(selector).first()
  await loc.waitFor({ state: 'visible', timeout: ms })
  const box = await loc.boundingBox()
  if (!box) throw new Error(`"${selector}" has no size on screen`)
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  if (x < 0 || y < 0 || x > viewport.width || y > viewport.height) throw new Error(`"${selector}" is outside the window; add { "scrollTo": "${selector}" } before this step`)
  return [x, y]
}

function secret(s) {
  if (!s.env) return null
  const v = process.env[s.env]
  if (v === undefined) throw new Error(`Environment variable ${s.env} is not set`)
  return v
}

async function step(page, s, ctx) {
  const ms = s.timeout ?? timeout
  const { viewport, idle } = ctx
  if (s.goto) await page.goto(new URL(s.goto, base).href, { waitUntil: 'networkidle', timeout: Math.max(ms, 30000) })
  else if (s.click || s.hover) {
    const [x, y] = await center(page, s.click ?? s.hover, ms, viewport)
    await page.mouse.move(x, y, { steps: 18 })
    await page.waitForTimeout(150)
    if (s.click) await page.mouse.click(x, y)
  } else if (s.type) {
    const [x, y] = await center(page, s.type, ms, viewport)
    await page.mouse.move(x, y, { steps: 18 })
    await page.mouse.click(x, y)
    await page.keyboard.type(secret(s) ?? s.text ?? '', { delay: s.delay ?? 55 })
  } else if (s.drag) {
    // Press on the element, move by dx/dy in visible steps, release: sliders, split handles, canvases.
    const [x, y] = await center(page, s.drag, ms, viewport)
    await page.mouse.move(x, y, { steps: 18 })
    await page.waitForTimeout(150)
    await page.mouse.down()
    await page.mouse.move(x + (s.dx ?? 0), y + (s.dy ?? 0), { steps: s.steps ?? 30 })
    await page.mouse.up()
  } else if (s.fill) {
    // Sets a value without typing, for inputs that have no keyboard path, such as a color picker.
    // It may sit in a scrolled panel outside the crop, so bring it into view first.
    const el = page.locator(s.fill).first()
    await el.waitFor({ state: 'attached', timeout: ms })
    await el.scrollIntoViewIfNeeded({ timeout: ms })
    await el.fill(String(secret(s) ?? s.value ?? ''), { timeout: ms })
  } else if (s.select) {
    const el = page.locator(s.select).first()
    await el.waitFor({ state: 'visible', timeout: ms })
    await el.selectOption(s.label !== undefined ? { label: String(s.label) } : String(s.value ?? ''), { timeout: ms })
  } else if (s.press) {
    if (showKeys) await page.evaluate((l) => window.__fdKeys?.(l), keyLabel(s.press, process.platform)).catch(() => {})
    await page.keyboard.press(keyCombo(s.press))
  } else if (s.scroll !== undefined) await page.mouse.wheel(0, s.scroll)
  else if (s.scrollTo) {
    // Smooth, so the scroll shows in the recording; done when the element has stopped moving.
    const el = page.locator(s.scrollTo).first()
    await el.waitFor({ state: 'attached', timeout: ms })
    await el.evaluate((e, block) => e.scrollIntoView({ behavior: 'smooth', block }), s.block ?? 'center')
    let prev = null
    for (let i = 0; i < 60; i++) {
      await page.waitForTimeout(50)
      const b = await el.boundingBox()
      const now = b && `${Math.round(b.x)},${Math.round(b.y)}`
      if (now === prev) break
      prev = now
    }
  } else if (s.waitFor) await page.locator(s.waitFor).first().waitFor({ state: 'visible', timeout: ms })
  else if (s.gone) await page.locator(s.gone).first().waitFor({ state: 'hidden', timeout: ms })
  else if (s.waitForText) await page.getByText(s.waitForText).first().waitFor({ state: 'visible', timeout: ms })
  else if (s.waitForUrl) await page.waitForURL((u) => u.href.includes(s.waitForUrl), { timeout: ms })
  else if (s.idle) await idle(ms)
  if (s.until === 'idle') await idle(ms)
  else if (s.until) {
    await page.locator(s.until).first().waitFor({ state: 'visible', timeout: ms }).catch(async (e) => {
      if (!/Timeout/.test(e.message)) throw e
      throw new Error(`Waited ${ms / 1000} s after the step for "${s.until}" to appear (${await diagnose(page, s.until)})`)
    })
  }
  if (s.wait) await page.waitForTimeout(s.wait)
}

// Runs steps, remembering which one is running for the report.
async function run(page, steps, phase, state, ctx) {
  for (let i = 0; i < (steps ?? []).length; i++) {
    state.where = `${phase} ${i + 1}: ${describeStep(steps[i])}`
    state.step = steps[i]
    await step(page, steps[i], ctx)
  }
}

// One error line, without Playwright's call log.
const reasonOf = (e) => e.message.split('\n')[0].replace(/^(locator|page|mouse|keyboard)\.\w+: /, '').replace(/^Timeout (\d+)ms exceeded\.?/, (_, n) => `Waited ${n / 1000} s and gave up.`)

function loadCookies(file) {
  const data = JSON.parse(readFileSync(file, 'utf8'))
  const cookies = Array.isArray(data) ? data : data.cookies
  if (!Array.isArray(cookies)) throw new Error(`${file}: expected a list of cookies or { "cookies": [...] }`)
  // A cookie with no domain belongs to the shot list's URL.
  return cookies.map((c) => (c.domain || c.url ? c : { ...c, url: new URL(base).origin }))
}

const browser = await chromium.launch()
const work = mkdtempSync(join(tmpdir(), 'showpiece-capture-'))
const results = []
const reportFile = join(here, 'capture-report.md')
const rel = (p) => relative(process.cwd(), p) || p
try {
  // Signing in: a saved storage state, a cookie file, then the login steps, run once and shared by every shot.
  let storageState = list.storageState ? fromList(list.storageState) : undefined
  const cookies = list.cookies ? loadCookies(fromList(list.cookies)) : []
  if (list.login) {
    const viewport = list.viewport ?? { width: 1280, height: 800 }
    const context = await browser.newContext({ viewport, storageState })
    if (cookies.length) await context.addCookies(cookies)
    const page = await context.newPage()
    const state = {}
    try {
      const steps = list.login[0]?.goto ? list.login : [{ goto: '/' }, ...list.login]
      await run(page, steps, 'login step', state, { viewport, idle: trackNetwork(page) })
      storageState = await context.storageState()
    } catch (e) {
      const shot = join(here, 'login.failed.png')
      await page.screenshot({ path: shot }).catch(() => {})
      const r = { label: 'login', ok: false, where: state.where, reason: reasonOf(e), screenshot: relative(here, shot), url: page.url() }
      results.push(r)
      console.error(`login: ${r.where}: ${r.reason} (screenshot: ${rel(shot)})`)
    } finally {
      await context.close()
    }
  }
  const loginFailed = results.some((r) => !r.ok)

  for (const shot of loginFailed ? [] : list.shots) {
    if (args.only && shot.name !== args.only) continue
    for (const variant of expandVariants(list, shot)) {
      if (args.variant && variant.name !== args.variant) continue
      results.push(await record(shot, variant, storageState, cookies))
    }
  }
} finally {
  await browser.close()
  rmSync(work, { recursive: true, force: true })
}

const failed = results.filter((r) => !r.ok)
if (failed.length) {
  writeFileSync(reportFile, reportMarkdown(results, { listFile: relative(here, resolve(listFile)) }))
  console.error(`\n${failed.length} of ${results.length} failed:`)
  for (const r of failed) console.error(`  ${r.label}: ${r.where ? r.where + ': ' : ''}${r.reason}`)
  console.error(`Report: ${rel(reportFile)}`)
} else if (!args.only && !args.variant) rmSync(reportFile, { force: true })
process.exit(failed.length ? 1 : 0)

async function record(shot, variant, storageState, cookies) {
  const label = variant.name ? `${shot.name} (${variant.name})` : shot.name
  const out = resolve(here, outName(shot, variant))
  const stem = out.replace(/\.gif$/i, '')
  const failShot = `${stem}.failed.png`
  const { viewport, scale } = variant
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale, colorScheme: variant.theme, isMobile: variant.isMobile, reducedMotion: 'no-preference', storageState })
  if (cookies.length) await context.addCookies(cookies)
  await context.addInitScript(CURSOR)
  await context.addInitScript(KEYS)
  const masks = [...(list.mask ?? []), ...(shot.mask ?? [])]
  const sources = redactSources(list, shot)
  const masking = masks.length > 0 || sources.length > 0
  if (masking) await context.addInitScript(MASK(masks, sources))
  const page = await context.newPage()
  const pageErrors = []
  page.on('pageerror', (e) => pageErrors.push(e.message.split('\n')[0]))
  const ctx = { viewport, idle: trackNetwork(page) }
  const state = {}
  let recording = false
  let recorder = null
  try {
    await run(page, shot.setup, 'setup step', state, ctx)
    if (shot.start) await run(page, [{ goto: shot.start }], 'start', state, ctx)
    // Settle before the first frame: web fonts loaded and the network quiet (or 3 s, for apps that poll).
    state.where = 'before recording'
    await page.evaluate(() => document.fonts?.ready).catch(() => {})
    await ctx.idle(3000).catch(() => {})
    // Screenshots in a loop while the steps run: Chromium's screencast paints at 1x whatever the
    // deviceScaleFactor, but a screenshot's clip can scale it, at about 20 frames a second for an 800x500 page at 2x.
    const cdp = await context.newCDPSession(page)
    const frames = []
    recording = true
    recorder = (async () => {
      while (recording) {
        const t = Date.now() / 1000
        // The clip is in page coordinates, so follow the scroll position, or a scrolled page records its top.
        // Masks are redrawn in the same call, so the frame below never shows what moved out from under them.
        const { result } = await cdp.send('Runtime.evaluate', { expression: `(window.__fdMask && window.__fdMask(), [scrollX, scrollY])`, returnByValue: true })
        const [x, y] = result.value ?? [0, 0]
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, clip: { x, y, width: viewport.width, height: viewport.height, scale } })
        frames.push({ t, data })
      }
    })()
    await page.mouse.move(viewport.width / 2, viewport.height + 5)
    await page.waitForTimeout(shot.lead ?? 600)
    await run(page, shot.steps, 'step', state, ctx)
    await page.waitForTimeout(shot.hold ?? 1500)
    const end = Date.now() / 1000
    recording = false
    await recorder
    // Where to crop: a selector's box (padded), measured at the end, when the shot shows the most.
    state.where = 'crop'
    let crop
    if (shot.crop) {
      const box = typeof shot.crop === 'string' ? await page.locator(shot.crop).first().boundingBox() : shot.crop
      if (!box) throw new Error(`Crop target not on screen: ${shot.crop}`)
      const pad = shot.pad ?? 16
      const x = Math.max(0, box.x - pad), y = Math.max(0, box.y - pad)
      crop = { x, y, w: Math.min(viewport.width - x, box.width + 2 * pad), h: Math.min(viewport.height - y, box.height + 2 * pad) }
      if (crop.w <= 0 || crop.h <= 0) throw new Error(`Crop target is outside the window: ${shot.crop}`)
    }
    if (frames.length < 2) throw new Error('Nothing moved on screen while the steps ran')
    state.where = 'encoding'
    // Each frame lasts until the next one was taken.
    const name = `${shot.name}${variant.name ? '-' + variant.name : ''}`
    const lines = ['ffconcat version 1.0']
    frames.forEach((f, i) => {
      const p = join(work, `${name}-${i}.png`)
      writeFileSync(p, Buffer.from(f.data, 'base64'))
      const next = i + 1 < frames.length ? frames[i + 1].t : end
      lines.push(`file '${p}'`, `duration ${Math.max(0.001, next - f.t).toFixed(3)}`)
    })
    lines.push(`file '${join(work, `${name}-${frames.length - 1}.png`)}'`)
    const concat = join(work, `${name}.txt`)
    writeFileSync(concat, lines.join('\n') + '\n')
    const k = Buffer.from(frames[0].data, 'base64').readUInt32BE(16) / viewport.width
    const width = shot.width ?? list.width ?? 1600
    const filters = [crop && `crop=${Math.round(crop.w * k)}:${Math.round(crop.h * k)}:${Math.round(crop.x * k)}:${Math.round(crop.y * k)}`, `scale='min(${width},iw)':-2:flags=lanczos`].filter(Boolean).join(',')
    encodeGif(concat, fps, out, filters)
    if (args.mp4) encodeMp4(concat, fps, out.replace(/\.gif$/i, '.mp4'), filters)
    const seconds = (end - frames[0].t).toFixed(1)
    const size = `${(statSync(out).size / 1024).toFixed(0)} KB`
    rmSync(failShot, { force: true })
    console.log(`${rel(out)}  ${size}  ${seconds} s`)
    return { label, ok: true, out: relative(here, out), size, seconds }
  } catch (e) {
    recording = false
    await recorder?.catch(() => {})
    // The failing frame: what the page showed when the step gave up, masked like the recording, with the
    // step's target outlined in red if it is on the page.
    const target = state.step && targetOf(state.step)
    let why = ''
    if (target) {
      why = await diagnose(page, target)
      await page.locator(target).first().evaluate((el) => { el.style.outline = '3px solid #e5342b'; el.style.outlineOffset = '2px' }, null, { timeout: 500 }).catch(() => {})
    }
    if (masking) await page.evaluate(() => window.__fdMask?.()).catch(() => {})
    const shotOk = await page.screenshot({ path: failShot, timeout: 5000 }).then(() => true, () => false)
    let reason = reasonOf(e)
    if (why && !reason.includes(target)) reason += ` (${why})`
    else if (why && /Waited/.test(reason)) reason += ` (${why})`
    const r = { label, ok: false, where: state.where, reason, screenshot: shotOk ? relative(here, failShot) : null, url: page.url(), pageErrors: pageErrors.slice(-3) }
    console.error(`${label}: ${r.where ? r.where + ': ' : ''}${reason}${shotOk ? ` (screenshot: ${rel(failShot)})` : ''}`)
    return r
  } finally {
    await context.close()
  }
}
