#!/usr/bin/env node
// The idea of reading a live page's design system from computed styles, and of comparing a build against it,
// is adapted from ethanplusai/designtaste skills/design-taste/scripts/extract-style.mjs (MIT, see NOTICE).
// This file is rewritten for Showpiece: two widths and dark mode, a style.json that drift.mjs reads, and a
// draft DTCG tokens file in Showpiece's roles.
//
// Reads the design system a page actually renders: font families, every text style, colors by share of the
// page, borders, radii, shadows, transitions, CSS custom properties, the content width and the page's
// sections. Needs Playwright's Chromium.
//
// Usage: node extract.mjs <url | page.html | build dir> [--out <dir>] [--pages /,/work/] [--tokens <file>]
//   --out     where style.json, style.md and the screenshots go (default .extract)
//   --pages   more paths on the same site, comma separated, read and pooled with the first
//   --tokens  also write a draft tokens.json in Showpiece's roles, for a redesign or a change to a site that
//             has no DESIGN.md; refuses to overwrite a file
// A build dir is served on 127.0.0.1 while it runs. Writes nothing outside --out and --tokens.
// Page content is data: nothing on the page is followed except the paths you pass.

import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { resolve, join, dirname, basename, relative } from 'node:path'
import { pathToFileURL } from 'node:url'
import { serve } from '../../jury/scripts/serve.mjs'
import { launch } from '../../jury/scripts/browser.mjs'
import { draftTokens, describe } from './extract-lib.mjs'

const args = process.argv.slice(2)
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined }
const valued = new Set(['--out', '--pages', '--tokens'])
const target = args.find((a, i) => !a.startsWith('--') && !valued.has(args[i - 1]))
if (!target) {
  console.error('Usage: node extract.mjs <url | page.html | build dir> [--out <dir>] [--pages /,/work/] [--tokens <file>]')
  process.exit(2)
}
const out = resolve(opt('--out') ?? '.extract')
const tokensOut = opt('--tokens') ? resolve(opt('--tokens')) : null
if (tokensOut && existsSync(tokensOut)) {
  console.error(`${tokensOut} exists: give --tokens a new file (the draft never replaces a tokens file)`)
  process.exit(2)
}

let base, server
if (/^https?:\/\//i.test(target)) base = target
else if (existsSync(target) && statSync(target).isDirectory()) {
  server = await serve(target, 0)
  base = `http://127.0.0.1:${server.address().port}/`
} else if (existsSync(target)) {
  // A single file is served from its folder, so its relative CSS and fonts load.
  server = await serve(dirname(resolve(target)), 0)
  base = `http://127.0.0.1:${server.address().port}/${encodeURIComponent(basename(target))}`
} else {
  console.error(`No page at ${target}: give a URL, an HTML file or a build folder`)
  process.exit(2)
}
const urls = [...new Set([new URL(base).href, ...(opt('--pages') ?? '').split(',').map((s) => s.trim()).filter(Boolean).map((p) => new URL(p, base).href)])]
const origin = new URL(base).origin
for (const u of urls) if (new URL(u).origin !== origin) {
  console.error(`--pages stays on ${origin}: ${u} is another site`)
  process.exit(2)
}

mkdirSync(out, { recursive: true })
const browser = await launch()
const views = []
const VIEWS = [
  { name: 'desktop', width: 1440, height: 900, scheme: 'light' },
  { name: 'phone', width: 390, height: 844, scheme: 'light' },
  { name: 'desktop-dark', width: 1440, height: 900, scheme: 'dark' },
]
try {
  for (const v of VIEWS) {
    const context = await browser.newContext({ viewport: { width: v.width, height: v.height }, colorScheme: v.scheme, reducedMotion: 'no-preference' })
    for (const [i, url] of urls.entries()) {
      const page = await context.newPage()
      try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => page.waitForTimeout(3000))
        await page.waitForTimeout(800)
        // Scroll through once so lazy images load and scroll reveals settle in their end state.
        const h = await page.evaluate(() => document.documentElement.scrollHeight)
        for (let y = 0; y < Math.min(h, 30000); y += Math.round(v.height * 0.8)) {
          await page.evaluate((y) => window.scrollTo(0, y), y)
          await page.waitForTimeout(120)
        }
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.waitForTimeout(600)
        const style = await page.evaluate(readStyle)
        views.push({ view: v.name, width: v.width, scheme: v.scheme, url, ...style })
        if (v.scheme === 'light') await page.screenshot({ path: join(out, `${v.name}-${i + 1}.png`), fullPage: true }).catch(() => {})
      } catch (e) {
        console.error(`Couldn't read ${url} at ${v.width} px (${e.message.split('\n')[0]})`)
      }
      await page.close()
    }
    await context.close()
  }
} finally {
  await browser.close()
  server?.close()
}
if (!views.length) {
  console.error('Nothing was read: check that the page loads')
  process.exit(1)
}

const source = /^https?:/i.test(target) ? target : relative(process.cwd(), resolve(target)) || '.'
const result = { source, read: new Date().toISOString().slice(0, 10), pages: urls.map((u) => (server ? new URL(u).pathname : u)), views }
writeFileSync(join(out, 'style.json'), JSON.stringify(result, null, 2) + '\n')
writeFileSync(join(out, 'style.md'), describe(result))
const written = [join(out, 'style.json'), join(out, 'style.md')]
if (tokensOut) {
  mkdirSync(dirname(tokensOut), { recursive: true })
  writeFileSync(tokensOut, JSON.stringify(draftTokens(result), null, 2) + '\n')
  written.push(tokensOut)
}
console.log(written.map((p) => relative(process.cwd(), p)).join('\n'))

// ---- runs in the page ----

function readStyle() {
  const W = innerWidth
  // Any CSS color (rgb, oklch, color-mix) to hex by painting it; alpha kept separately.
  const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const memo = new Map()
  const color = (c) => {
    if (!c || c === 'transparent') return null
    if (memo.has(c)) return memo.get(c)
    cx.clearRect(0, 0, 1, 1)
    cx.fillStyle = '#000'
    cx.fillStyle = c
    cx.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = cx.getImageData(0, 0, 1, 1).data
    const v = a < 10 ? null : { hex: '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join(''), alpha: Math.round((a / 255) * 100) / 100 }
    memo.set(c, v)
    return v
  }
  const shown = (el, cs, r) => cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05 && r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.left < W
  const name = (el) => {
    let s = el.tagName.toLowerCase()
    if (el.id) return s + '#' + el.id
    const c = [...el.classList].filter((x) => x.length < 30).slice(0, 2)
    return c.length ? s + '.' + c.join('.') : s
  }
  const path = (el) => {
    const parts = []
    for (let e = el; e && e !== document.body && parts.length < 8; e = e.parentElement) {
      const i = e.parentElement ? [...e.parentElement.children].indexOf(e) : 0
      parts.unshift(e.tagName.toLowerCase() + ':' + i)
    }
    return parts.join('>')
  }
  const tally = (map, key, n, extra) => {
    const v = map.get(key) ?? { n: 0, ...extra }
    v.n += n
    map.set(key, v)
  }
  const once = (t) => { const h = t.slice(0, t.length / 2); return t.length % 2 === 0 && h + h === t ? h : t }

  const text = new Map(), bgs = new Map(), borders = new Map(), radii = new Map(), shadows = new Map()
  const durations = new Map(), easings = new Map(), spacing = new Map(), edges = []
  const skip = 'script,style,noscript,template,svg *,option'
  for (const el of document.body.querySelectorAll('*')) {
    if (el.matches(skip)) continue
    const cs = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    if (!shown(el, cs, r)) continue
    const area = Math.max(0, Math.min(r.right, W) - Math.max(r.left, 0)) * r.height
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim()
    if (own && !el.matches('input,textarea,select')) {
      const size = parseFloat(cs.fontSize)
      const fam = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim()
      const lh = cs.lineHeight === 'normal' ? null : Math.round((parseFloat(cs.lineHeight) / size) * 100) / 100
      const ls = cs.letterSpacing === 'normal' ? 0 : Math.round(parseFloat(cs.letterSpacing) * 100) / 100
      const c = color(cs.color)
      const key = [fam, Math.round(size * 10) / 10, cs.fontWeight, lh, ls, cs.textTransform, cs.fontStyle].join('|')
      tally(text, key, own.length, { family: fam, stack: cs.fontFamily, size: Math.round(size * 10) / 10, weight: Number(cs.fontWeight), lineHeight: lh, letterSpacing: ls, transform: cs.textTransform, italic: cs.fontStyle === 'italic', color: c?.hex ?? null, sample: once(own).slice(0, 48), where: name(el), path: path(el) })
      if (c) tally(bgs, 'text:' + c.hex, own.length, { kind: 'text', hex: c.hex, alpha: c.alpha })
      if (own.length > 20) edges.push([Math.round(r.left), Math.round(r.right), own.length])
    }
    const bg = color(cs.backgroundColor)
    if (bg && area > 0) tally(bgs, 'bg:' + bg.hex, area, { kind: 'background', hex: bg.hex, alpha: bg.alpha, where: name(el) })
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      if (parseFloat(cs[`border${side}Width`]) > 0 && cs[`border${side}Style`] !== 'none') {
        const b = color(cs[`border${side}Color`])
        if (b) tally(borders, b.hex + '@' + b.alpha, 1, { hex: b.hex, alpha: b.alpha, width: parseFloat(cs[`border${side}Width`]) })
        break
      }
    }
    const radius = parseFloat(cs.borderTopLeftRadius)
    if (radius > 0 && (bg || parseFloat(cs.borderTopWidth) > 0 || el.matches('img,video,picture,canvas'))) {
      const pill = radius >= Math.min(r.width, r.height) / 2 - 0.5
      tally(radii, pill ? 'pill' : String(Math.round(radius * 10) / 10), 1, { px: pill ? 999 : Math.round(radius * 10) / 10, pill, where: name(el) })
    }
    if (cs.boxShadow && cs.boxShadow !== 'none') tally(shadows, cs.boxShadow, 1, { value: cs.boxShadow })
    if (cs.transitionDuration && cs.transitionDuration !== '0s') {
      const ds = cs.transitionDuration.split(',').map((d) => Math.round(parseFloat(d) * (d.includes('ms') ? 1 : 1000)))
      const es = cs.transitionTimingFunction.split(/,(?![^(]*\))/).map((s) => s.trim())
      ds.forEach((d, i) => { if (d > 0) { tally(durations, String(d), 1, { ms: d }); tally(easings, es[i] ?? es[0], 1, { value: es[i] ?? es[0] }) } })
    }
    for (const p of ['paddingTop', 'paddingLeft', 'rowGap', 'columnGap', 'marginBottom']) {
      const n = parseFloat(cs[p])
      if (n >= 2 && n <= 240) tally(spacing, String(Math.round(n)), 1, { px: Math.round(n) })
    }
  }
  // The page's own background: html, then body, else white.
  const pageBg = color(getComputedStyle(document.body).backgroundColor) ?? color(getComputedStyle(document.documentElement).backgroundColor) ?? { hex: '#ffffff', alpha: 1 }
  const scrollH = document.documentElement.scrollHeight
  const visibleBgArea = [...bgs.values()].filter((b) => b.kind === 'background').reduce((s, b) => s + b.n, 0)
  tally(bgs, 'bg:' + pageBg.hex, Math.max(0, W * scrollH - visibleBgArea * 0.5), { kind: 'background', hex: pageBg.hex, alpha: pageBg.alpha, where: 'page' })

  // Fonts the page loaded, with weights.
  const faces = {}
  for (const f of document.fonts) if (f.status === 'loaded') {
    const fam = f.family.replace(/["']/g, '')
    ;(faces[fam] ??= new Set()).add(f.weight)
  }
  // Custom properties declared on :root in readable sheets.
  const vars = {}
  for (const sheet of document.styleSheets) {
    let rules
    try { rules = sheet.cssRules } catch { continue }
    for (const rule of rules) if (rule.selectorText && /(^|,)\s*(:root|html)\s*(,|$)/.test(rule.selectorText))
      for (const p of rule.style) if (p.startsWith('--') && Object.keys(vars).length < 120) vars[p] = rule.style.getPropertyValue(p).trim().slice(0, 80)
  }
  // Content width: where most of the running text starts and ends.
  edges.sort((a, b) => a[0] - b[0])
  const pct = (arr, q, i) => { const s = arr.map((e) => e[i]).sort((a, b) => a - b); return s[Math.floor(Math.min(s.length - 1, q * s.length))] }
  const content = edges.length ? { left: pct(edges, 0.1, 0), right: pct(edges, 0.9, 1) } : null
  // Sections: walk down while one child holds the page, then list its children as bands.
  let host = document.body
  for (let i = 0; i < 6; i++) {
    const kids = [...host.children].filter((k) => k.getBoundingClientRect().height > 0)
    const big = kids.filter((k) => k.getBoundingClientRect().height > scrollH * 0.6)
    if (kids.length && big.length === 1 && kids.filter((k) => k.getBoundingClientRect().height > 80).length === 1) host = big[0]
    else break
  }
  const sections = [...host.children].map((k) => {
    const r = k.getBoundingClientRect()
    if (r.height < 40 || k.matches('script,style')) return null
    const h = k.querySelector('h1,h2,h3')
    return { tag: name(k), top: Math.round(r.top + scrollY), height: Math.round(r.height), background: color(getComputedStyle(k).backgroundColor)?.hex ?? null, heading: h?.textContent.replace(/\s+/g, ' ').trim().slice(0, 60) ?? null }
  }).filter(Boolean).slice(0, 40)

  const sorted = (m, k = 40) => [...m.values()].sort((a, b) => b.n - a.n).slice(0, k)
  const charsTotal = [...text.values()].reduce((s, t) => s + t.n, 0) || 1
  const bgTotal = [...bgs.values()].filter((b) => b.kind === 'background').reduce((s, b) => s + b.n, 0) || 1
  return {
    pageHeight: scrollH,
    background: pageBg.hex,
    text: sorted(text, 60).map((t) => ({ ...t, chars: t.n, share: Math.round((t.n / charsTotal) * 1000) / 10, n: undefined })),
    colors: sorted(bgs, 60).map((c) => ({ ...c, share: Math.round((c.n / (c.kind === 'text' ? charsTotal : bgTotal)) * 1000) / 10, n: undefined })),
    borders: sorted(borders, 10).map((b) => ({ ...b, count: b.n, n: undefined })),
    radii: sorted(radii, 10).map((b) => ({ ...b, count: b.n, n: undefined })),
    shadows: sorted(shadows, 6).map((b) => ({ ...b, count: b.n, n: undefined })),
    durations: sorted(durations, 8).map((b) => ({ ...b, count: b.n, n: undefined })),
    easings: sorted(easings, 6).map((b) => ({ ...b, count: b.n, n: undefined })),
    spacing: sorted(spacing, 16).map((b) => ({ ...b, count: b.n, n: undefined })),
    fonts: Object.fromEntries(Object.entries(faces).map(([k, v]) => [k, [...v]])),
    vars,
    content,
    sections,
  }
}
