#!/usr/bin/env node
// Generates platform themes from one DTCG tokens file (Design Tokens Format
// Module 2025.10, plus the `showpiece` extensions in references/tokens.md).
//
// Usage: node tokens.mjs <tokens.json> --out <dir> [--targets css,swift,kotlin,ts]
//          [--package com.example.theme] [--stdout <target>]
//
// Writes tokens.css, Tokens.swift, Tokens.kt and tokens.ts into --out. Zero
// dependencies, Node 18+. Reads only the tokens file. Exit code 1 if a token
// can't be read; nothing is written then.

import { writeFileSync, mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { loadTokens, parseColor, toHex, toArgbInt, toPx, toMs, toWeight, families, spring, springCurve, kebab, camel, kind, BASE_PX } from './lib.mjs'

const args = process.argv.slice(2)
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : dflt
}
const file = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')))
if (!file) {
  console.error('Usage: node tokens.mjs <tokens.json> --out <dir> [--targets css,swift,kotlin,ts] [--package com.example.theme]')
  process.exit(2)
}
const targets = (opt('targets', 'css,swift,kotlin,ts')).split(',').map((s) => s.trim())
const pkg = opt('package', 'design.tokens')
const stdout = opt('stdout')
const outDir = opt('out')
if (!stdout && !outDir) {
  console.error('Give --out <dir>, or --stdout <target> to print one file.')
  process.exit(2)
}

let tokens
try {
  tokens = loadTokens(resolve(file))
} catch (e) {
  console.error(`Can't read ${file}: ${e.message}`)
  process.exit(1)
}

// ---- normalize ----
// Names and paths from the tokens file are written into Swift, Kotlin, CSS and
// TypeScript source, so anything that could break out of a string or an
// expression is refused rather than escaped.
const safeFamily = /^[A-Za-z0-9 _.'-]+$/
const safeRes = /^R\.font\.[a-z0-9_]+$|^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*\.R\.font\.[a-z0-9_]+$/
const safePackage = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/
const problems = []
if (!safePackage.test(pkg)) problems.push(`--package "${pkg}" isn't a Kotlin package name (lowercase words separated by dots)`)
const groups = { color: [], font: [], type: [], space: [], radius: [], duration: [], ease: [], spring: [] }
// A token's name inside its platform group: color.brand.accent -> brand-accent,
// motion.spring.snap -> snap. Group words are dropped while one segment remains.
const groupWords = new Set(['color', 'colors', 'font', 'fonts', 'type', 'typography', 'text', 'space', 'spacing', 'size', 'sizes', 'radius', 'radii', 'motion', 'duration', 'durations', 'ease', 'easing', 'spring', 'springs'])
const nameOf = (t) => {
  const s = [...t.segments]
  while (s.length > 1 && groupWords.has(s[0].toLowerCase())) s.shift()
  return s.join('-')
}

for (const t of tokens.values()) {
  for (const e of t.errors) problems.push(`${t.path}: ${e}`)
  const k = kind(t)
  const name = nameOf(t)
  if (k === 'color') {
    const light = parseColor(t.resolved)
    const dark = t.dark === undefined ? null : parseColor(t.dark)
    if (!light) { problems.push(`${t.path}: not an sRGB color or hex`); continue }
    if (t.dark !== undefined && !dark) { problems.push(`${t.path}: dark value is not an sRGB color or hex`); continue }
    groups.color.push({ t, name, light, dark })
  } else if (k === 'font') {
    const fam = families(t.resolved)
    if (!fam.length) { problems.push(`${t.path}: empty fontFamily`); continue }
    const bad = fam.find((f) => typeof f !== 'string' || !safeFamily.test(f))
    if (bad !== undefined) { problems.push(`${t.path}: font family ${JSON.stringify(bad)} has characters a family name can't have`); continue }
    const badRes = (t.ext.android?.fonts ?? []).find((x) => typeof x?.res !== 'string' || !safeRes.test(x.res))
    if (badRes) { problems.push(`${t.path}: android font ${JSON.stringify(badRes?.res)} isn't a resource like R.font.name_weight`); continue }
    groups.font.push({ t, name, fam, android: t.ext.android?.fonts ?? null })
  } else if (k === 'type') {
    const v = t.resolved ?? {}
    const size = toPx(v.fontSize)
    if (size === null) { problems.push(`${t.path}: typography needs fontSize as a dimension`); continue }
    const fam = families(v.fontFamily)
    const badFam = fam.find((f) => typeof f !== 'string' || !safeFamily.test(f))
    if (badFam !== undefined) { problems.push(`${t.path}: font family ${JSON.stringify(badFam)} has characters a family name can't have`); continue }
    const famToken = typeof t.value?.fontFamily === 'string' && /^\{.+\}$/.test(t.value.fontFamily) ? t.value.fontFamily.slice(1, -1) : null
    const tracking = toPx(v.letterSpacing) ?? 0
    groups.type.push({
      t, name, size,
      webMax: toPx(t.ext.webMax) ?? size,
      weight: toWeight(v.fontWeight) ?? 400,
      leading: typeof v.lineHeight === 'number' ? v.lineHeight : 1.2,
      trackingEm: tracking / size,
      fam, famToken,
      textStyle: t.ext.textStyle ?? 'body',
    })
  } else if (k === 'space' || k === 'radius') {
    const px = toPx(t.resolved)
    if (px === null) { problems.push(`${t.path}: dimension needs { value, unit: px | rem }`); continue }
    groups[k].push({ t, name, px })
  } else if (k === 'duration') {
    const ms = toMs(t.resolved)
    if (ms === null) { problems.push(`${t.path}: duration needs { value, unit: ms | s }`); continue }
    groups.duration.push({ t, name, ms })
  } else if (k === 'spring') {
    const ms = toMs(t.resolved)
    if (ms === null || ms <= 0) { problems.push(`${t.path}: spring needs a duration above 0`); continue }
    const bounce = t.ext.bounce
    if (bounce <= -1 || bounce >= 1) { problems.push(`${t.path}: bounce must be between -1 and 1`); continue }
    groups.spring.push({ t, name, ms, bounce, ...spring(ms / 1000, bounce), curve: springCurve(ms / 1000, bounce) })
  } else if (k === 'ease') {
    const v = t.resolved
    if (!Array.isArray(v) || v.length !== 4 || !v.every((n) => typeof n === 'number') || v[0] < 0 || v[0] > 1 || v[2] < 0 || v[2] > 1) {
      problems.push(`${t.path}: cubicBezier needs [x1, y1, x2, y2] with x in 0..1`)
      continue
    }
    groups.ease.push({ t, name, v })
  }
}
for (const [g, list] of Object.entries(groups)) {
  const seen = new Map()
  for (const item of list) {
    const id = camel(item.name)
    if (seen.has(id)) problems.push(`${item.t.path} and ${seen.get(id)} both become ${g} "${id}"; rename one`)
    else seen.set(id, item.t.path)
  }
}
// Durations, easings and springs share one Motion namespace in SwiftUI.
{
  const seen = new Map()
  for (const item of [...groups.duration, ...groups.ease, ...groups.spring]) {
    const id = camel(item.name)
    if (seen.has(id)) problems.push(`${item.t.path} and ${seen.get(id)} both become Motion.${id}; rename one`)
    else seen.set(id, item.t.path)
  }
}
if (problems.length) {
  for (const p of problems) console.error(`error ${p}`)
  process.exit(1)
}

const hasDark = groups.color.some((c) => c.dark)
const n = (x, d = 3) => +x.toFixed(d)
const header = (c) => `${c} Generated by showpiece direct/scripts/tokens.mjs from ${file}. Edit the tokens, not this file.`

// ---- CSS ----
const cssFamilies = (fam) => fam.map((x) => (/^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+|math|emoji|fangsong)$/.test(x) ? x : `"${x}"`)).join(', ')
function css() {
  const lines = [`/* ${header('').trim()} */`, ':root {']
  const color = (c, v) => `  --color-${kebab(c.name)}: ${toHex(v)}${v.a < 1 ? Math.round(v.a * 255).toString(16).padStart(2, '0') : ''};`
  for (const c of groups.color) lines.push(color(c, c.light))
  for (const f of groups.font) lines.push(`  --font-${kebab(f.name)}: ${cssFamilies(f.fam)};`)
  for (const s of groups.type) {
    const id = `--type-${kebab(s.name)}`
    let size
    if (s.webMax !== s.size) {
      // Fluid from a 360 px phone to a 1440 px desktop.
      const slope = (s.webMax - s.size) / (1440 - 360)
      const base = s.size - slope * 360
      const lo = Math.min(s.size, s.webMax), hi = Math.max(s.size, s.webMax)
      size = `clamp(${n(lo / BASE_PX)}rem, ${n(base / BASE_PX)}rem + ${n(slope * 100)}vw, ${n(hi / BASE_PX)}rem)`
    } else size = `${n(s.size / BASE_PX)}rem`
    const fam = s.famToken && groups.font.find((f) => f.t.path === s.famToken) ? `var(--font-${kebab(groups.font.find((f) => f.t.path === s.famToken).name)})` : cssFamilies(s.fam)
    lines.push(`  ${id}-family: ${fam};`, `  ${id}-size: ${size};`, `  ${id}-weight: ${s.weight};`, `  ${id}-leading: ${n(s.leading)};`, `  ${id}-tracking: ${n(s.trackingEm, 4)}em;`)
  }
  for (const s of groups.space) lines.push(`  --space-${kebab(s.name)}: ${n(s.px / BASE_PX)}rem;`)
  for (const r of groups.radius) lines.push(`  --radius-${kebab(r.name)}: ${n(r.px)}px;`)
  for (const d of groups.duration) lines.push(`  --duration-${kebab(d.name)}: ${n(d.ms)}ms;`)
  for (const e of groups.ease) lines.push(`  --ease-${kebab(e.name)}: cubic-bezier(${e.v.join(', ')});`)
  for (const s of groups.spring) {
    lines.push(`  --spring-${kebab(s.name)}: linear(${s.curve.points.map((p) => n(p)).join(', ')});`)
    lines.push(`  --spring-${kebab(s.name)}-duration: ${s.curve.settleMs}ms;`)
  }
  lines.push('}')
  if (hasDark) {
    const dark = groups.color.filter((c) => c.dark).map((c) => color(c, c.dark).replace(/^ {2}/, '    '))
    lines.push('', '@media (prefers-color-scheme: dark) {', '  :root:not([data-theme="light"]) {', ...dark, '  }', '}', '', ':root[data-theme="dark"] {', ...dark.map((l) => l.replace(/^ {4}/, '  ')), '}')
  }
  return lines.join('\n') + '\n'
}

// Identifiers that are keywords get backticks in both languages.
const swiftKeywords = new Set(['as', 'break', 'case', 'catch', 'class', 'continue', 'default', 'defer', 'do', 'else', 'enum', 'extension', 'fallthrough', 'false', 'for', 'func', 'guard', 'if', 'import', 'in', 'init', 'inout', 'internal', 'is', 'let', 'nil', 'operator', 'private', 'protocol', 'public', 'repeat', 'return', 'self', 'static', 'struct', 'subscript', 'super', 'switch', 'throw', 'throws', 'true', 'try', 'typealias', 'var', 'where', 'while'])
const kotlinKeywords = new Set(['as', 'break', 'class', 'continue', 'do', 'else', 'false', 'for', 'fun', 'if', 'in', 'interface', 'is', 'null', 'object', 'package', 'return', 'super', 'this', 'throw', 'true', 'try', 'typealias', 'typeof', 'val', 'var', 'when', 'while'])
const sid = (name) => { const id = camel(name); return swiftKeywords.has(id) ? `\`${id}\`` : id }
const kid = (name) => { const id = camel(name); return kotlinKeywords.has(id) ? `\`${id}\`` : id }

// ---- SwiftUI ----
const swiftStyles = ['largeTitle', 'title', 'title2', 'title3', 'headline', 'subheadline', 'body', 'callout', 'footnote', 'caption', 'caption2']
const swiftWeight = (w) => (w <= 150 ? 'ultraLight' : w <= 250 ? 'thin' : w <= 350 ? 'light' : w <= 450 ? 'regular' : w <= 550 ? 'medium' : w <= 650 ? 'semibold' : w <= 750 ? 'bold' : w <= 850 ? 'heavy' : 'black')
const swiftHex = (c) => `0x${toHex(c).slice(1).toUpperCase()}`
function swift() {
  const L = [`${header('//')}`, '', 'import SwiftUI', '#if canImport(UIKit)', 'import UIKit', '#elseif canImport(AppKit)', 'import AppKit', '#endif', '']
  L.push('public enum Tokens {')
  L.push('  public enum Colors {')
  for (const c of groups.color) {
    const la = n(c.light.a), da = c.dark ? n(c.dark.a) : la
    L.push(c.dark
      ? `    public static let ${sid(c.name)} = Color(light: ${swiftHex(c.light)}, ${la}, dark: ${swiftHex(c.dark)}, ${da})`
      : `    public static let ${sid(c.name)} = Color(hex: ${swiftHex(c.light)}, alpha: ${la})`)
  }
  L.push('  }', '')
  L.push('  /// Family names as installed. Bundle the font files and list them under UIAppFonts in Info.plist.')
  L.push('  public enum FontNames {')
  for (const f of groups.font) L.push(`    public static let ${sid(f.name)} = ${JSON.stringify(f.fam[0])}`)
  L.push('  }', '')
  L.push('  /// Text styles scale with Dynamic Type through `relativeTo`.')
  L.push('  public enum TextStyles {')
  for (const s of groups.type) {
    const style = swiftStyles.includes(s.textStyle) ? s.textStyle : 'body'
    L.push(`    public static let ${sid(s.name)} = TextStyleToken(family: ${JSON.stringify(s.fam[0] ?? 'System')}, size: ${n(s.size)}, weight: .${swiftWeight(s.weight)}, lineHeight: ${n(s.leading)}, tracking: ${n(s.trackingEm * s.size)}, relativeTo: .${style})`)
  }
  L.push('  }', '')
  if (groups.space.length) {
    L.push('  public enum Spacing {')
    for (const s of groups.space) L.push(`    public static let ${sid(s.name)}: CGFloat = ${n(s.px)}`)
    L.push('  }', '')
  }
  if (groups.radius.length) {
    L.push('  public enum Radius {')
    for (const r of groups.radius) L.push(`    public static let ${sid(r.name)}: CGFloat = ${n(r.px)}`)
    L.push('  }', '')
  }
  L.push('  public enum Motion {')
  for (const d of groups.duration) L.push(`    public static let ${sid(d.name)}: Double = ${n(d.ms / 1000)}`)
  for (const e of groups.ease) L.push(`    public static func ${sid(e.name)}(duration: Double) -> Animation { .timingCurve(${e.v.join(', ')}, duration: duration) }`)
  for (const s of groups.spring) L.push(`    public static let ${sid(s.name)}: Animation = .spring(duration: ${n(s.ms / 1000)}, bounce: ${n(s.bounce)})`)
  L.push('  }', '}', '')
  L.push(`public struct TextStyleToken {
  public let family: String
  public let size: CGFloat
  public let weight: Font.Weight
  public let lineHeight: CGFloat
  public let tracking: CGFloat
  public let relativeTo: Font.TextStyle

  public var font: Font {
    (family == "System" ? Font.system(size: size) : Font.custom(family, size: size, relativeTo: relativeTo)).weight(weight)
  }
}

public extension View {
  /// Font, tracking and line spacing from one token. Line spacing is the
  /// extra space between lines: (lineHeight - 1) x size.
  func textStyle(_ token: TextStyleToken) -> some View {
    self.font(token.font)
      .tracking(token.tracking)
      .lineSpacing(max(0, (token.lineHeight - 1) * token.size))
  }
}

extension Color {
  init(hex: UInt32, alpha: Double = 1) {
    self.init(.sRGB,
              red: Double((hex >> 16) & 0xFF) / 255,
              green: Double((hex >> 8) & 0xFF) / 255,
              blue: Double(hex & 0xFF) / 255,
              opacity: alpha)
  }

  init(light: UInt32, _ lightAlpha: Double, dark: UInt32, _ darkAlpha: Double) {
    #if canImport(UIKit)
    self.init(uiColor: UIColor { traits in
      traits.userInterfaceStyle == .dark ? UIColor(Color(hex: dark, alpha: darkAlpha)) : UIColor(Color(hex: light, alpha: lightAlpha))
    })
    #elseif canImport(AppKit)
    self.init(nsColor: NSColor(name: nil) { appearance in
      appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua ? NSColor(Color(hex: dark, alpha: darkAlpha)) : NSColor(Color(hex: light, alpha: lightAlpha))
    })
    #else
    self.init(hex: light, alpha: lightAlpha)
    #endif
  }
}`)
  return L.join('\n') + '\n'
}

// ---- Jetpack Compose ----
const roleMap = { ground: ['background', 'surface'], ink: ['onBackground', 'onSurface'], accent: ['primary'], onAccent: ['onPrimary'], muted: ['onSurfaceVariant'], line: ['outline', 'outlineVariant'], surface: ['surfaceVariant'] }
function kotlin() {
  const L = [header('//'), '', `package ${pkg}`, '']
  L.push('import androidx.compose.animation.core.CubicBezierEasing', 'import androidx.compose.animation.core.SpringSpec', 'import androidx.compose.animation.core.spring')
  L.push('import androidx.compose.material3.ColorScheme', 'import androidx.compose.material3.darkColorScheme', 'import androidx.compose.material3.lightColorScheme')
  L.push('import androidx.compose.ui.graphics.Color', 'import androidx.compose.ui.text.TextStyle', 'import androidx.compose.ui.text.font.Font', 'import androidx.compose.ui.text.font.FontFamily', 'import androidx.compose.ui.text.font.FontWeight')
  L.push('import androidx.compose.ui.unit.dp', 'import androidx.compose.ui.unit.em', 'import androidx.compose.ui.unit.sp', '')
  L.push('object Tokens {')
  L.push('    object Colors {')
  for (const c of groups.color) L.push(`        val ${kid(c.name)} = Color(0x${toArgbInt(c.light)})`)
  L.push('    }', '')
  if (hasDark) {
    L.push('    object DarkColors {')
    for (const c of groups.color) L.push(`        val ${kid(c.name)} = Color(0x${toArgbInt(c.dark ?? c.light)})`)
    L.push('    }', '')
  }
  const scheme = (fn, obj) => {
    const args = []
    for (const c of groups.color) for (const role of roleMap[camel(c.name)] ?? []) args.push(`${role} = ${obj}.${kid(c.name)}`)
    return `    val ${fn === 'lightColorScheme' ? 'LightScheme' : 'DarkScheme'}: ColorScheme = ${fn}(${args.length ? '\n        ' + args.join(',\n        ') + ',\n    ' : ''})`
  }
  L.push(scheme('lightColorScheme', 'Colors'))
  if (hasDark) L.push(scheme('darkColorScheme', 'DarkColors'))
  L.push('')
  L.push('    /** Families from res/font. A family with no `android.fonts` in the tokens uses the system font. */')
  L.push('    object Fonts {')
  for (const f of groups.font) {
    if (f.android?.length) L.push(`        val ${kid(f.name)} = FontFamily(${f.android.map((x) => `Font(${x.res}, FontWeight(${toWeight(x.weight) ?? 400}))`).join(', ')})`)
    else L.push(`        val ${kid(f.name)}: FontFamily = FontFamily.Default // ${f.fam[0]}: no android.fonts in the tokens`)
  }
  L.push('    }', '')
  L.push('    object Type {')
  for (const s of groups.type) {
    const fam = s.famToken && groups.font.find((f) => f.t.path === s.famToken) ? `Fonts.${kid(groups.font.find((f) => f.t.path === s.famToken).name)}` : 'FontFamily.Default'
    L.push(`        val ${kid(s.name)} = TextStyle(fontFamily = ${fam}, fontWeight = FontWeight(${s.weight}), fontSize = ${n(s.size)}.sp, lineHeight = ${n(s.size * s.leading)}.sp, letterSpacing = (${n(s.trackingEm, 4)}).em)`)
  }
  L.push('    }', '')
  if (groups.space.length) {
    L.push('    object Spacing {')
    for (const s of groups.space) L.push(`        val ${kid(s.name)} = ${n(s.px)}.dp`)
    L.push('    }', '')
  }
  if (groups.radius.length) {
    L.push('    object Radius {')
    for (const r of groups.radius) L.push(`        val ${kid(r.name)} = ${n(r.px)}.dp`)
    L.push('    }', '')
  }
  L.push('    object Motion {')
  for (const d of groups.duration) L.push(`        const val ${camel(d.name)}Ms = ${Math.round(d.ms)}`)
  for (const e of groups.ease) L.push(`        val ${kid(e.name)} = CubicBezierEasing(${e.v.map((x) => `${x}f`).join(', ')})`)
  for (const s of groups.spring) L.push(`        fun <T> ${kid(s.name)}(): SpringSpec<T> = spring(dampingRatio = ${n(s.dampingRatio)}f, stiffness = ${n(s.stiffness, 1)}f)`)
  L.push('    }', '}')
  return L.join('\n') + '\n'
}

// ---- React Native / Expo ----
function ts() {
  const L = [header('//'), '']
  const colors = (pick) => '{\n' + groups.color.map((c) => { const v = pick(c); return `    ${camel(c.name)}: '${toHex(v)}${v.a < 1 ? Math.round(v.a * 255).toString(16).padStart(2, '0') : ''}',` }).join('\n') + '\n  }'
  L.push(`export const colors = {\n  light: ${colors((c) => c.light)},\n  dark: ${colors((c) => c.dark ?? c.light)},\n} as const\n`)
  L.push(`export const fonts = {\n${groups.font.map((f) => `  ${camel(f.name)}: ${JSON.stringify(f.fam[0])},`).join('\n')}\n} as const\n`)
  L.push('/** Sizes in points; React Native scales them with the system font size unless allowFontScaling is off. */')
  L.push(`export const type = {\n${groups.type.map((s) => `  ${camel(s.name)}: { fontFamily: ${JSON.stringify(s.fam[0] ?? 'System')}, fontSize: ${n(s.size)}, lineHeight: ${n(s.size * s.leading)}, letterSpacing: ${n(s.trackingEm * s.size)}, fontWeight: '${s.weight}' },`).join('\n')}\n} as const\n`)
  L.push(`export const spacing = {\n${groups.space.map((s) => `  ${camel(s.name)}: ${n(s.px)},`).join('\n')}\n} as const\n`)
  L.push(`export const radius = {\n${groups.radius.map((r) => `  ${camel(r.name)}: ${n(r.px)},`).join('\n')}\n} as const\n`)
  L.push('/** Durations in ms, easings as cubic-bezier control points for Easing.bezier(...), springs for withSpring(). */')
  L.push(`export const motion = {\n  duration: {\n${groups.duration.map((d) => `    ${camel(d.name)}: ${Math.round(d.ms)},`).join('\n')}\n  },\n  easing: {\n${groups.ease.map((e) => `    ${camel(e.name)}: [${e.v.join(', ')}] as const,`).join('\n')}\n  },\n  spring: {\n${groups.spring.map((s) => `    ${camel(s.name)}: { mass: 1, stiffness: ${n(s.stiffness, 1)}, damping: ${n(s.damping, 2)} },`).join('\n')}\n  },\n} as const`)
  return L.join('\n') + '\n'
}

const makers = { css: ['tokens.css', css], swift: ['Tokens.swift', swift], kotlin: ['Tokens.kt', kotlin], ts: ['tokens.ts', ts] }
for (const tgt of targets) if (!makers[tgt]) { console.error(`Unknown target "${tgt}". Use css, swift, kotlin or ts.`); process.exit(2) }
if (stdout) {
  if (!makers[stdout]) { console.error(`Unknown target "${stdout}".`); process.exit(2) }
  process.stdout.write(makers[stdout][1]())
} else {
  mkdirSync(resolve(outDir), { recursive: true })
  for (const tgt of targets) {
    const [name, make] = makers[tgt]
    writeFileSync(join(resolve(outDir), name), make())
    console.log(`wrote ${join(outDir, name)}`)
  }
}
