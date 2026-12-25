// Shared helpers for tokens.mjs and check-design.mjs: read a DTCG tokens file
// (Design Tokens Format Module 2025.10), resolve aliases, parse colors and
// dimensions, measure WCAG contrast and turn a spring into curves each platform
// can use. Zero dependencies, Node 18+. Never writes anything.

import { readFileSync } from 'node:fs'

export const BASE_PX = 16 // 1rem

// Flatten a token tree into { path -> token }. $type is inherited from groups.
export function flatten(tree) {
  const out = new Map()
  const walk = (node, path, inherited) => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return
    const type = node.$type ?? inherited
    if ('$value' in node) {
      out.set(path.join('.'), {
        path: path.join('.'),
        segments: path,
        type,
        value: node.$value,
        description: node.$description,
        ext: node.$extensions?.showpiece ?? {},
      })
      return
    }
    for (const [k, v] of Object.entries(node)) if (!k.startsWith('$')) walk(v, [...path, k], type)
  }
  walk(tree, [], undefined)
  return out
}

export function loadTokens(file) {
  const tree = JSON.parse(readFileSync(file, 'utf8'))
  return resolveAll(flatten(tree))
}

const aliasRe = /^\{([^{}]+)\}$/

// Resolve every alias, including in dark values and inside composite values.
// Unresolvable aliases and cycles are recorded on token.errors.
export function resolveAll(tokens) {
  const resolveValue = (v, seen, errors) => {
    if (typeof v === 'string') {
      const m = aliasRe.exec(v)
      if (!m) return v
      const target = tokens.get(m[1])
      if (!target) { errors.push(`alias ${v} points at no token`); return undefined }
      if (seen.has(m[1])) { errors.push(`alias cycle through ${m[1]}`); return undefined }
      return resolveValue(target.value, new Set([...seen, m[1]]), errors)
    }
    if (Array.isArray(v)) return v.map((x) => resolveValue(x, seen, errors))
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolveValue(x, seen, errors)]))
    return v
  }
  for (const t of tokens.values()) {
    t.errors = []
    t.resolved = resolveValue(t.value, new Set([t.path]), t.errors)
    // Aliased tokens with no $type of their own take the target's.
    if (!t.type && typeof t.value === 'string' && aliasRe.test(t.value)) t.type = tokens.get(aliasRe.exec(t.value)[1])?.type
    if (t.ext.dark !== undefined) t.dark = resolveValue(t.ext.dark, new Set([t.path]), t.errors)
  }
  return tokens
}

// ---- color ----

// Returns { r, g, b, a } with channels 0..1, or null.
export function parseColor(v) {
  if (typeof v === 'string') return parseHex(v)
  if (!v || typeof v !== 'object') return null
  if (v.colorSpace === 'srgb' && Array.isArray(v.components) && v.components.length === 3 && v.components.every((c) => typeof c === 'number')) {
    const [r, g, b] = v.components
    return { r, g, b, a: typeof v.alpha === 'number' ? v.alpha : 1 }
  }
  // Other color spaces: fall back to the hex the spec lets files carry.
  if (typeof v.hex === 'string') {
    const c = parseHex(v.hex)
    if (c && typeof v.alpha === 'number') c.a = v.alpha
    return c
  }
  return null
}

function parseHex(s) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(s.trim())
  if (!m) return null
  let h = m[1]
  if (h.length === 3) h = [...h].map((c) => c + c).join('')
  const n = (i) => parseInt(h.slice(i, i + 2), 16) / 255
  return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) : 1 }
}

const byte = (x) => Math.round(Math.min(1, Math.max(0, x)) * 255)
export const toHex = (c) => '#' + [c.r, c.g, c.b].map((x) => byte(x).toString(16).padStart(2, '0')).join('')
export const toArgbInt = (c) => [c.a, c.r, c.g, c.b].map((x) => byte(x).toString(16).padStart(2, '0')).join('').toUpperCase()

// WCAG 2.x relative luminance and contrast ratio. Alpha is composited over `under`.
export function luminance(c) {
  const lin = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b)
}
export function over(fg, bg) {
  if (fg.a >= 1) return fg
  return { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 }
}
export function contrast(fg, bg) {
  const a = luminance(over(fg, bg))
  const b = luminance(bg)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

// ---- dimensions, durations, weights ----

export function toPx(v) {
  if (typeof v === 'number') return v
  if (v && typeof v === 'object' && typeof v.value === 'number') {
    if (v.unit === 'px') return v.value
    if (v.unit === 'rem') return v.value * BASE_PX
  }
  return null
}
export function toMs(v) {
  if (v && typeof v === 'object' && typeof v.value === 'number') {
    if (v.unit === 'ms') return v.value
    if (v.unit === 's') return v.value * 1000
  }
  return null
}
const weightNames = { thin: 100, hairline: 100, 'extra-light': 200, 'ultra-light': 200, light: 300, normal: 400, regular: 400, book: 400, medium: 500, 'semi-bold': 600, 'demi-bold': 600, bold: 700, 'extra-bold': 800, 'ultra-bold': 800, black: 900, heavy: 900, 'extra-black': 950, 'ultra-black': 950 }
export function toWeight(v) {
  if (typeof v === 'number' && v >= 1 && v <= 1000) return v
  if (typeof v === 'string' && weightNames[v]) return weightNames[v]
  return null
}
export const families = (v) => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : [])

// ---- springs ----
// A spring is written the way SwiftUI's Spring(duration:bounce:) takes it, with
// mass 1: stiffness = (2π / duration)², damping ratio = 1 − bounce (bounce ≥ 0)
// or 1 / (1 + bounce) (bounce < 0). Compose and Reanimated take the stiffness
// and ratio; CSS gets a linear() easing sampled from the same motion.
export function spring(durationS, bounce) {
  const omega = (2 * Math.PI) / durationS
  const stiffness = omega ** 2
  const dampingRatio = bounce >= 0 ? 1 - bounce : 1 / (1 + bounce)
  const damping = 2 * dampingRatio * omega
  return { stiffness, dampingRatio, damping, omega }
}

// Step response of the spring from 0 to 1. Returns the settle time (position
// within 0.1% of the target and nearly at rest) and evenly spaced samples.
export function springCurve(durationS, bounce, samples = 40) {
  const { stiffness, damping } = spring(durationS, bounce)
  const dt = 1 / 4000
  let x = 0, v = 0, t = 0
  const path = [[0, 0]]
  let settledAt = null
  while (t < 10) {
    const a = stiffness * (1 - x) - damping * v
    v += a * dt
    x += v * dt
    t += dt
    path.push([t, x])
    if (Math.abs(1 - x) < 0.001 && Math.abs(v) < 0.01) {
      if (settledAt === null) settledAt = t
    } else settledAt = null
    if (settledAt !== null && t - settledAt > 0.05) break
  }
  const end = settledAt ?? t
  const pts = []
  let j = 0
  for (let i = 0; i <= samples; i++) {
    const at = (end * i) / samples
    while (j < path.length - 1 && path[j + 1][0] <= at) j++
    pts.push(i === samples ? 1 : path[j][1])
  }
  return { settleMs: Math.round(end * 1000), points: pts }
}

// ---- names ----
export const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()
export function camel(s) {
  const parts = s.split(/[^a-zA-Z0-9]+|(?<=[a-z0-9])(?=[A-Z])/).filter(Boolean)
  const id = parts.map((p, i) => (i ? p[0].toUpperCase() + p.slice(1).toLowerCase() : p.toLowerCase())).join('')
  return /^[0-9]/.test(id) ? `n${id}` : id || 'token'
}

// Which group a token belongs to, by its $type and top-level name.
export function kind(t) {
  if (t.type === 'color') return 'color'
  if (t.type === 'typography') return 'type'
  if (t.type === 'fontFamily') return 'font'
  if (t.type === 'cubicBezier') return 'ease'
  if (t.type === 'duration') return typeof t.ext.bounce === 'number' ? 'spring' : 'duration'
  if (t.type === 'dimension') {
    const top = t.segments[0]
    if (/^radius|^radii|^corner/i.test(top)) return 'radius'
    return 'space'
  }
  return 'other'
}

// Two concepts that share a layout rule, or both a display face and a ground color, are one design twice.
export function alike(concepts) {
  const key = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const near = (a, b) => a && b && Math.hypot(...a.map((v, i) => v - b[i])) < 40
  const out = []
  for (let i = 0; i < concepts.length; i++) for (let j = i + 1; j < concepts.length; j++) {
    const [a, b] = [concepts[i], concepts[j]]
    const same = []
    if (key(a.layout) && key(a.layout) === key(b.layout)) same.push(`the layout rule "${a.layout}"`)
    if (key(a.signature) && key(a.signature) === key(b.signature)) same.push(`the signature "${a.signature}"`)
    if (key(a.face) && key(a.face) === key(b.face) && near(a.ground, b.ground)) same.push(`the display face (${a.face}) on nearly the same ground color`)
    if (same.length) out.push(`${a.name} and ${b.name} share ${same.join(' and ')}: a choice between them is a choice of words`)
  }
  return out
}
