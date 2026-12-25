#!/usr/bin/env node
// Checks a project's DESIGN.md and tokens file against references/guidelines.md:
// the decisions that must be written down, grey-box wireframes for every section or screen, the color roles and their contrast in
// every mode, minimum text sizes, Dynamic Type and Android font wiring for the
// platforms the brief names, and reflex choices that need a written reason.
// Zero dependencies, Node 18+.
//
// Usage: node check-design.mjs [project dir] [--json]
// Reads only local files and never edits anything. Exit code 1 if any error.

import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { resolve, join, relative, isAbsolute } from 'node:path'
import { flatten, resolveAll, parseColor, contrast, toHex, toPx, families, kind, alike } from './lib.mjs'

const args = process.argv.slice(2)
const json = args.includes('--json')
const root = resolve(args.find((a) => !a.startsWith('--')) ?? '.')
if (!existsSync(root) || !statSync(root).isDirectory()) {
  console.error(`No project folder at ${root}`)
  process.exit(2)
}
const findings = []
const add = (level, rule, message, file) => findings.push({ level, rule, message, file: file ? relative(root, file) : undefined })
const summary = { design: null, tokens: null, platforms: [], modes: ['light'], concepts: 0, precedents: 0, carries: 0, leads: null, echoes: null, wireframes: null, frames: 0, styleFrames: 0 }

// ---- DESIGN.md ----
const designPath = join(root, 'DESIGN.md')
let design = ''
if (!existsSync(designPath)) add('error', 'design-missing', 'No DESIGN.md at the project root: write it from templates/DESIGN.md before building')
else {
  design = readFileSync(designPath, 'utf8')
  summary.design = 'DESIGN.md'
}

const section = (name) => {
  const re = new RegExp(`^##\\s+${name}\\b[^\\n]*\\n([\\s\\S]*?)(?=^##\\s|(?![\\s\\S]))`, 'mi')
  const m = re.exec(design)
  return m ? m[1] : null
}
const field = (text, name) => {
  const m = new RegExp(`^\\s*[-*]?\\s*\\**${name}\\**\\s*:\\s*(.*)$`, 'mi').exec(text ?? '')
  return m ? m[1].trim() : null
}
const carriesNames = []
const empty = (v) => !v || /^(\.\.\.|…|tbd|todo|-|—|n\/a|<.*>|\{\{.*\}\})$/i.test(v.trim())

if (design) {
  for (const s of ['Brief', 'Concepts', 'Concept card', 'System', 'Platforms', 'Genericness test']) {
    if (section(s) === null) add('error', 'section', `DESIGN.md has no "## ${s}" section`, designPath)
  }
  if (section('Assumptions') === null) add('warn', 'section', 'No "## Assumptions" section: list every fact you inferred or invented, or write "None"', designPath)

  const brief = section('Brief') ?? ''
  const platformsLine = field(brief, 'Platforms') ?? ''
  const want = []
  // Any website has phone visitors, so naming the web names mobile web too.
  if (/desktop|(?<!mobile |phone )\b(web|website|site)\b/i.test(platformsLine)) want.push('web')
  if (/\b(web|website|site)\b/i.test(platformsLine)) want.push('mobile-web')
  if (/\bios\b|iphone|ipad|swiftui/i.test(platformsLine)) want.push('ios')
  if (/android|compose/i.test(platformsLine)) want.push('android')
  summary.platforms = [...new Set(want)]
  if (empty(platformsLine)) add('error', 'platforms', 'The Brief has no "Platforms:" line (desktop web, mobile web, iOS, Android)', designPath)
  for (const f of ['Subject', 'Audience', 'Job']) if (empty(field(brief, f))) add('error', 'brief', `The Brief has no "${f}:"`, designPath)

  const card = section('Concept card') ?? ''
  const cardFields = ['Idea', 'Anchor', 'Metaphor', 'Signature', 'Emotion', 'Motion verb', 'Screenshot']
  for (const f of cardFields) if (empty(field(card, f))) add('error', 'concept-card', `The concept card has no "${f}:"`, designPath)
  if (summary.platforms.some((p) => p !== 'web') && empty(field(card, 'Signature on touch'))) {
    add('error', 'concept-card', 'The brief names a touch platform but the concept card has no "Signature on touch:". Design the touch version of the signature; never drop it on phones', designPath)
  }

  // The Carries map: every section or screen, and how the concept shows up there.
  const carries = section('Carries')
  if (carries === null) {
    add('error', 'carries', 'DESIGN.md has no "## Carries" map: name every section or screen you plan and how the concept shows up there. A concept that only lives in the hero is a style', designPath)
  } else {
    const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
    const lines = carries.split('\n').filter((l) => /^\s*\|/.test(l) && !/^\s*\|[\s:|-]+\|\s*$/.test(l))
    const header = lines.length ? cells(lines[0]) : []
    const tableRows = lines.slice(1).map(cells)
    const filled = tableRows.filter((r) => r[0] && !empty(r[1]))
    summary.carries = filled.length
    for (const r of tableRows) if (r[0]) carriesNames.push(r[0])
    for (const r of tableRows) if (r[0] && empty(r[1])) add('error', 'carries', `"${r[0]}" carries nothing in the Carries map: give it a layout, component, motion, copy or image move from the concept, or one small element from it as an echo`, designPath)
    if (tableRows.length < 3) add('warn', 'carries', 'The Carries map has fewer than three sections or screens: list every one you plan', designPath)
    const heroOnly = /hero|first screen|above the fold|splash|landing|intro/i
    if (filled.length && filled.every((r) => heroOnly.test(r[0]))) add('error', 'carries', 'Only the hero carries the concept in the Carries map: make one to three later sections set pieces (lead) and give the rest an echo', designPath)
    // Lead or echo: the idea at full strength in the hero and a few set pieces, one small element of it everywhere else.
    const wi = header.findIndex((h) => /^(weight|level|lead or echo)$/i.test(h))
    if (wi < 0) {
      if (tableRows.length) add('warn', 'carries', 'The Carries map has no "Weight" column: mark each row lead (the hero and one to three set pieces carry the idea at full strength) or echo (one small element of it on a quieter base)', designPath)
    } else {
      const weight = (r) => (r[wi] ?? '').toLowerCase()
      for (const r of filled) if (!/^(lead|echo)$/.test(weight(r))) add('error', 'carries', `"${r[0]}" has no weight in the Carries map: write lead or echo`, designPath)
      const leads = filled.filter((r) => weight(r) === 'lead')
      summary.leads = leads.length
      summary.echoes = filled.filter((r) => weight(r) === 'echo').length
      if (filled[0] && weight(filled[0]) === 'echo') add('warn', 'carries', `"${filled[0][0]}" opens the site as an echo: the first screen leads with the signature`, designPath)
      if (leads.length > 4 || (filled.length >= 4 && leads.length > filled.length / 2)) {
        add('warn', 'carries', `${leads.length} of ${filled.length} rows lead: the idea at full strength in every section reads as one frame repeated and gets heavy. Keep the hero and one to three set pieces as lead and echo the rest`, designPath)
      }
      if (filled.length >= 4 && leads.length < 2) add('warn', 'carries', 'Only one row leads: pick one to three set pieces after the hero where the idea runs at full strength', designPath)
    }
    const systemOnly = /^(palette|colou?rs?|type|typography|fonts?|accent|tokens?)(\s*(,|and|\+)\s*(palette|colou?rs?|type|typography|fonts?|accent|tokens?))*$/i
    for (const r of filled) if (r[2] && systemOnly.test(r[2])) add('warn', 'carries', `"${r[0]}" is carried by ${r[2]} alone: palette and type carry the system, not the idea`, designPath)
  }

  const concepts = section('Concepts') ?? ''
  const rows = concepts.split('\n').filter((l) => /^\s*\|/.test(l) && !/^\s*\|[\s:|-]+\|\s*$/.test(l))
  summary.concepts = Math.max(0, rows.length - 1)
  const listed = (concepts.match(/^\s*(?:###|\d+\.|[-*])\s+\S/gm) ?? []).length
  if (Math.max(summary.concepts, listed) < 3) add('warn', 'concepts', 'Fewer than three concepts written down: generate three from different territories and score them', designPath)

  // Style frames: one drawn page per concept, so the pick is made from pictures. A warning, like precedents.
  const framesDir = join(root, 'design', 'frames')
  let drawn = []
  try { drawn = readdirSync(framesDir).filter((f) => f.endsWith('.html')) } catch {}
  summary.styleFrames = drawn.length
  if (drawn.length < 3) add('warn', 'frames', `${drawn.length} style frame(s) in design/frames: draw a hero and an echo section for each concept before you pick (references/frames.md)`, designPath)
  const told = drawn.map((f) => {
    const tag = (readFileSync(join(framesDir, f), 'utf8').match(/<html\b[^>]*>/i) ?? [''])[0]
    const data = (k) => tag.match(new RegExp(`data-${k}="([^"]*)"`, 'i'))?.[1]
    return { name: f, layout: data('layout'), signature: data('signature') }
  })
  for (const m of alike(told)) add('warn', 'frames', m, designPath)

  // Precedents and the profile are warnings, so designs written before the step still build.
  const precedents = section('Precedents')
  if (precedents === null) add('warn', 'precedents', 'No "## Precedents" section: profile the site and read three to five sites in its business space before the concepts (references/precedents.md)', designPath)
  else {
    const prow = precedents.split('\n').filter((l) => /^\s*\|/.test(l) && !/^\s*\|[\s:|-]+\|\s*$/.test(l))
    summary.precedents = Math.max(0, prow.length - 1)
    if (summary.precedents < 3) add('warn', 'precedents', `${summary.precedents} precedent(s) in the table: read three to five, from the award category and from real competitors`, designPath)
    for (const f of ['Keep', 'Break']) if (empty(field(precedents, f))) add('warn', 'precedents', `The Precedents section has no "${f}:" line: ${f === 'Keep' ? 'what the field agrees on that serves the visitor' : "the field's habits the concept leaves behind"}`, designPath)
  }
  for (const f of ['Field', 'Compared with']) if (empty(field(brief, f))) add('warn', 'profile', `The Brief has no "${f}:" line: profile the site before you look for precedents`, designPath)

  const generic = section('Genericness test') ?? ''
  if (generic.replace(/\s/g, '').length < 40) add('warn', 'genericness', 'The genericness test is empty: say what a generic model would have produced and what you changed', designPath)

  const platforms = section('Platforms') ?? ''
  const platformHeads = { 'mobile-web': /mobile web|phone/i, ios: /\bios\b|iphone/i, android: /android/i }
  for (const p of summary.platforms) if (platformHeads[p] && !platformHeads[p].test(platforms)) add('warn', 'platforms', `The brief names ${p} but "## Platforms" says nothing about it: write what changes there (navigation, signature, type, motion)`, designPath)

  if (/lorem ipsum|\{\{[^}]+\}\}/i.test(design)) add('error', 'placeholder', 'Template placeholder or lorem ipsum left in DESIGN.md', designPath)
}

// ---- wireframes ----
// Grey boxes before color: every section or screen in the Carries map, with its layout family, its carrier and,
// on web pages, its phone composition. The file is untrusted data: it is read as text and never run.
if (design) {
  let wfPath = join(root, 'design', 'wireframes.html')
  const wfLine = /^\s*[-*]?\s*\**Wireframes\**\s*:\s*`?([^`\s]+\.html)`?/mi.exec(design)
  if (wfLine) wfPath = resolve(root, wfLine[1])
  if (relative(root, wfPath).startsWith('..') || isAbsolute(relative(root, wfPath))) {
    add('error', 'wireframes', `"Wireframes: ${wfLine[1]}" points outside the project`, designPath)
  } else if (!existsSync(wfPath)) {
    add('error', 'wireframes', `No wireframes at ${relative(root, wfPath)}: grey-box every section or screen in the Carries map from templates/wireframes.html, and review them, before the system and the build`)
  } else {
    summary.wireframes = relative(root, wfPath)
    const html = readFileSync(wfPath, 'utf8')
    const attr = (tag, name) => {
      const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag)
      return m ? (m[1] ?? m[2]).trim() : null
    }
    // Whole start tags, quoted values included, so a carrier like "an arrow -> down" doesn't end the tag.
    const tags = html.match(/<[a-z][a-z0-9-]*(?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*\s*\/?>/gi) ?? []
    const frames = tags.filter((tag) => /\sdata-section\s*=/i.test(tag)).map((tag) => ({
      name: attr(tag, 'data-section'), family: attr(tag, 'data-family'), carrier: attr(tag, 'data-carrier'),
      phone: attr(tag, 'data-phone'), page: attr(tag, 'data-page'),
    }))
    summary.frames = frames.length
    if (/\{\{[^}]+\}\}|lorem ipsum/i.test(html)) add('error', 'placeholder', 'Template placeholder or lorem ipsum left in the wireframes: real headlines and real copy lengths', wfPath)
    if (!frames.length) add('error', 'wireframes', 'The wireframes have no <section data-section="...">: one per section or screen in the Carries map', wfPath)
    for (const f of frames) {
      const who = f.name ? `"${f.name}"` : 'A section'
      if (!f.name) add('error', 'wireframes', 'A data-section is empty: name it as in the Carries map', wfPath)
      if (empty(f.family)) add('error', 'wireframes', `${who} has no data-family: name its layout family (site/references/layout.md) or screen pattern`, wfPath)
      if (empty(f.carrier)) add('error', 'wireframes', `${who} has no data-carrier: say how the concept shows up there in grey, before color and type`, wfPath)
      if (f.page !== null && empty(f.phone)) add('error', 'wireframes', `${who} is a web section with no data-phone: compose it for 390 px, don't leave it to the squeeze`, wfPath)
    }
    const key = (s) => (s ?? '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
    const drawn = new Set(frames.map((f) => key(f.name)))
    for (const n of carriesNames) if (!drawn.has(key(n))) add('error', 'wireframes', `"${n}" is in the Carries map but has no wireframe`, wfPath)
    const listed = new Set(carriesNames.map(key))
    if (carriesNames.length) for (const f of frames) if (f.name && !listed.has(key(f.name))) add('warn', 'wireframes', `"${f.name}" is wireframed but not in the Carries map: add its row`, wfPath)
    const byPage = new Map()
    for (const f of frames) {
      if (f.page === null || empty(f.family)) continue
      const k = `${key(f.page)}\u0000${key(f.family)}`
      if (byPage.has(k)) add('error', 'wireframes', `"${f.name}" repeats the ${f.family} family of "${byPage.get(k)}" on the ${f.page} page: each family at most once per page`, wfPath)
      else byPage.set(k, f.name)
    }
  }
}

// ---- tokens ----
const tokenCandidates = [join(root, 'design', 'tokens.json'), join(root, 'tokens.json')]
const declared = /^\s*[-*]?\s*\**Tokens\**\s*:\s*`?([^`\s]+\.json)`?/mi.exec(design)
if (declared) {
  const p = resolve(root, declared[1])
  // DESIGN.md is untrusted: a "Tokens:" path may not lead outside the project.
  if (relative(root, p).startsWith('..') || isAbsolute(relative(root, p))) add('error', 'tokens-path', `"Tokens: ${declared[1]}" points outside the project`, designPath)
  else tokenCandidates.unshift(p)
}
const tokensPath = tokenCandidates.find((p) => existsSync(p))
let tokens = null
if (!tokensPath) add('error', 'tokens-missing', 'No tokens file (design/tokens.json, tokens.json, or the path on a "Tokens:" line in DESIGN.md)')
else {
  summary.tokens = relative(root, tokensPath)
  try {
    tokens = resolveAll(flatten(JSON.parse(readFileSync(tokensPath, 'utf8'))))
  } catch (e) {
    add('error', 'tokens-json', `Can't parse: ${e.message}`, tokensPath)
  }
}

if (tokens) {
  for (const t of tokens.values()) for (const e of t.errors) add('error', 'alias', `${t.path}: ${e}`, tokensPath)
  const colors = new Map()
  const colorNames = new Set()
  for (const t of tokens.values()) {
    if (t.type !== 'color') continue
    const name = t.segments.at(-1)
    colorNames.add(name)
    const light = parseColor(t.resolved)
    if (!light) { add('error', 'color', `${t.path}: not an sRGB color or hex`, tokensPath); continue }
    let dark = null
    if (t.dark !== undefined) {
      dark = parseColor(t.dark)
      if (!dark) { add('error', 'color', `${t.path}: dark value is not an sRGB color or hex`, tokensPath); continue }
    }
    if (typeof t.resolved === 'object' && t.resolved?.hex && t.resolved.components && toHex(parseColor(t.resolved.hex)) !== toHex(light)) {
      add('warn', 'color', `${t.path}: hex ${t.resolved.hex} doesn't match its components (${toHex(light)}); platforms use the components`, tokensPath)
    }
    colors.set(name, { light, dark, path: t.path })
  }
  for (const role of ['ground', 'ink', 'muted', 'accent']) if (!colorNames.has(role)) add('error', 'roles', `No color.${role}: every palette names ground, ink, muted and accent`, tokensPath)
  const anyDark = [...colors.values()].some((c) => c.dark)
  if (anyDark) {
    summary.modes.push('dark')
    for (const role of ['ground', 'ink', 'muted', 'accent', 'onAccent']) {
      const c = colors.get(role)
      if (c && !c.dark) add('error', 'dark-mode', `color.${role} has no dark value while others do: design both modes or neither`, tokensPath)
    }
  }
  const pair = (fg, bg, min, level, why) => {
    const f = colors.get(fg), b = colors.get(bg)
    if (!f || !b) return
    for (const mode of summary.modes) {
      const fc = mode === 'dark' ? f.dark ?? f.light : f.light
      const bc = mode === 'dark' ? b.dark ?? b.light : b.light
      const r = contrast(fc, bc)
      if (r < min) add(level, 'contrast', `${fg} on ${bg} (${mode}) is ${r.toFixed(2)}:1, under ${min}:1 (${why})`, tokensPath)
    }
  }
  pair('ink', 'ground', 4.5, 'error', 'WCAG 1.4.3, body text')
  pair('muted', 'ground', 4.5, 'error', 'WCAG 1.4.3, secondary text')
  pair('onAccent', 'accent', 4.5, 'error', 'WCAG 1.4.3, text on accent buttons')
  pair('accent', 'ground', 3, 'warn', 'WCAG 1.4.11, controls and focus rings in the accent')
  if (colors.has('accent') && !colors.has('onAccent')) add('warn', 'roles', 'No color.onAccent: name the text color used on accent fills', tokensPath)

  // Type
  const fams = new Set()
  const firstFamily = (v) => families(v)[0]?.split(',')[0].replace(/["']/g, '').trim() // the rest of a stack is fallbacks
  const typeTokens = [...tokens.values()].filter((t) => t.type === 'typography')
  if (!typeTokens.length) add('error', 'type', 'No typography tokens: write at least display, body and label', tokensPath)
  for (const t of typeTokens) {
    const v = t.resolved ?? {}
    if (firstFamily(v.fontFamily)) fams.add(firstFamily(v.fontFamily))
    const size = toPx(v.fontSize)
    if (size === null) { add('error', 'type', `${t.path}: fontSize must be a dimension in px or rem`, tokensPath); continue }
    const name = t.segments.at(-1).toLowerCase()
    if (/^body|^text$|^paragraph/.test(name) && size < 16) add('error', 'type-size', `${t.path}: body text is ${size}px; use 16px or more (17pt is the iOS default body)`, tokensPath)
    else if (size < 11) add('error', 'type-size', `${t.path}: ${size}px is under the 11pt smallest iOS text style`, tokensPath)
    else if (size < 12) add('warn', 'type-size', `${t.path}: ${size}px is small for web UI text; 12px or more with AA contrast`, tokensPath)
    if (typeof v.lineHeight === 'number' && /^body|^text$|^paragraph/.test(name) && (v.lineHeight < 1.4 || v.lineHeight > 1.7)) add('warn', 'leading', `${t.path}: body leading ${v.lineHeight}; 1.45 to 1.6 reads best`, tokensPath)
    if (summary.platforms.includes('ios') && !t.ext.textStyle) add('warn', 'dynamic-type', `${t.path}: no showpiece.textStyle, so SwiftUI scales it with .body; name the iOS text style it should track`, tokensPath)
  }
  for (const t of tokens.values()) if (t.type === 'fontFamily') if (firstFamily(t.resolved)) fams.add(firstFamily(t.resolved))
  const named = [...fams].filter((f) => !/^(system-ui|sans-serif|serif|monospace|ui-\w+|-apple-system|BlinkMacSystemFont|cursive)$/i.test(f))
  if (named.length > 3) add('warn', 'families', `${named.length} font families (${named.join(', ')}); two is the norm, a third only if small and functional`, tokensPath)
  const reflex = named.filter((f) => /^(Inter|Fraunces|Instrument Serif|Playfair Display|Playfair)$/i.test(f))
  for (const f of reflex) if (!new RegExp(`${f}[^\\n]*(because|reason|why)|(because|reason|why)[^\\n]*${f}`, 'i').test(design)) {
    add('warn', 'reflex-font', `${f} is a reflex choice for generated designs; keep it only with a written reason in DESIGN.md`, designPath)
  }
  if (summary.platforms.includes('android')) {
    for (const t of tokens.values()) if (t.type === 'fontFamily' && !t.ext.android?.fonts?.length && !/^(system-ui|sans-serif|serif|monospace)$/i.test(families(t.resolved)[0] ?? '')) {
      add('warn', 'android-fonts', `${t.path}: no showpiece.android.fonts, so Compose falls back to the system font`, tokensPath)
    }
  }

  // Motion
  const springs = [...tokens.values()].filter((t) => kind(t) === 'spring')
  const eases = [...tokens.values()].filter((t) => t.type === 'cubicBezier')
  if (!springs.length && !eases.length) add('warn', 'motion', 'No easing or spring tokens: the motion language needs at least one curve', tokensPath)
  if (summary.platforms.some((p) => p === 'ios' || p === 'android') && !springs.length) add('warn', 'motion', 'Native platforms are named but there is no spring token; iOS and Android motion is spring-based', tokensPath)
}

if (json) console.log(JSON.stringify({ summary, findings }, null, 2))
else {
  console.log(`${root}: ${summary.design ?? 'no DESIGN.md'}, ${summary.tokens ?? 'no tokens'}, ${summary.wireframes ? `${summary.frames} wireframes` : 'no wireframes'}, platforms: ${summary.platforms.join(', ') || 'none'}, modes: ${summary.modes.join(', ')}`)
  if (!findings.length) console.log('No findings.')
  for (const f of findings) console.log(`${f.level.padEnd(5)} ${f.rule.padEnd(15)}${f.file ? `${f.file}: ` : ''}${f.message}`)
}
process.exit(findings.some((f) => f.level === 'error') ? 1 : 0)
