#!/usr/bin/env node
// Reads an app's SwiftUI, Jetpack Compose or React Native source and flags what breaks the design system or
// accessibility: hard-coded colors and type sizes, text that won't scale, motion that ignores Reduce Motion,
// taps VoiceOver and TalkBack can't reach, unlabeled icon buttons and small targets. Each rule names its
// evidence in references/research.md. Heuristics on source text, not a compiler: read each finding.
// Reads only local files; never edits anything. Zero dependencies.
// Usage: node check-app.mjs <app dir> [--json]

import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { join, extname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const SKIP_DIRS = new Set(['node_modules', '.git', 'build', 'Pods', 'DerivedData', '.gradle', '.expo', 'dist', 'ios', 'android', '.build'])
const NATIVE_DIRS = new Set(['ios', 'android']) // skipped only inside an Expo project, where they're generated
const MAX_BYTES = 512 * 1024

// Each rule: id, level, the languages it reads, a test, the message. `line` tests one line; `file` tests the
// whole text and returns line numbers.
const has = (text, re) => re.test(text)
const lineOf = (text, index) => text.slice(0, index).split('\n').length
const RULES = [
  // ---- SwiftUI ----
  { id: 'swift-fixed-font', level: 'warn', lang: 'swift', line: /\.system\(\s*size:|\.custom\([^)]*fixedSize:\s*true/,
    msg: 'fixed font size: it won\'t follow Dynamic Type; use a Tokens.TextStyles style (.textStyle) or .custom(_:size:relativeTo:)' },
  { id: 'swift-raw-color', level: 'warn', lang: 'swift', line: /Color\(\s*(red|hue|white):|#colorLiteral|UIColor\(\s*(red|hue|white):|Color\(\s*hex:/,
    msg: 'hard-coded color: use Tokens.Colors, which carries the dark-mode value' },
  { id: 'swift-motion-no-reduce', level: 'warn', lang: 'swift',
    file: (t) => has(t, /withAnimation\s*[({]|\.animation\(|\.transition\(|matchedGeometryEffect|\.phaseAnimator|\.keyframeAnimator/) && !has(t, /accessibilityReduceMotion/) ? [lineOf(t, t.search(/withAnimation\s*[({]|\.animation\(|\.transition\(|matchedGeometryEffect|\.phaseAnimator|\.keyframeAnimator/))] : [],
    msg: 'animates but never reads accessibilityReduceMotion; SwiftUI doesn\'t tone motion down for you, so give Reduce Motion a calmer version (a cross-fade, no travel)' },
  { id: 'swift-tap-gesture', level: 'warn', lang: 'swift', line: /\.onTapGesture\b/, unless: /\.isButton|accessibilityAction/,
    msg: 'a tap gesture is invisible to VoiceOver and keyboards; use a Button, or add .accessibilityAddTraits(.isButton) and a label' },
  { id: 'swift-small-target', level: 'warn', lang: 'swift', line: /\.frame\(\s*width:\s*([0-9.]+)\s*,\s*height:\s*([0-9.]+)\s*\)/, near: /Button|onTapGesture|Toggle/,
    test: (m) => Number(m[1]) < 44 || Number(m[2]) < 44,
    msg: 'a control under 44 by 44 pt; pad the hit area (.contentShape with a larger frame) to at least 44' },

  // ---- Jetpack Compose ----
  { id: 'kotlin-raw-color', level: 'warn', lang: 'kt', line: /\bColor\(\s*0x[0-9A-Fa-f]{6,8}|\bColor\(\s*red\s*=/,
    msg: 'hard-coded color: use MaterialTheme.colorScheme or Tokens.Colors, so dark mode follows' },
  { id: 'kotlin-unscaled-text', level: 'error', lang: 'kt', line: /\.dp\.toSp\(\)|fontSize\s*=\s*[^,)]*\.dp\b|\.value\.sp\b/,
    msg: 'text sized from dp won\'t follow the system font size (up to 200% on Android 14+); size text in sp from Tokens.Type' },
  { id: 'kotlin-raw-sp', level: 'warn', lang: 'kt', line: /fontSize\s*=\s*[0-9.]+\.sp/,
    msg: 'a type size outside the type scale; use a Tokens.Type style' },
  { id: 'kotlin-icon-button-no-label', level: 'error', lang: 'kt',
    file: (t) => [...t.matchAll(/IconButton\s*\([^]{0,400}?\)\s*\{[^{}]{0,400}?contentDescription\s*=\s*null/g)].map((m) => lineOf(t, m.index + m[0].lastIndexOf('contentDescription'))),
    msg: 'an icon button with contentDescription = null: TalkBack reads nothing; describe what it does ("Close", "Add to cart")' },
  { id: 'kotlin-small-target', level: 'warn', lang: 'kt', line: /\.size\(\s*([0-9.]+)\.dp\s*\)/, near: /clickable|toggleable|selectable/,
    test: (m) => Number(m[1]) < 48,
    msg: 'a tappable element under 48 by 48 dp; use minimumInteractiveComponentSize() or pad it to 48' },
  { id: 'kotlin-clickable-no-role', level: 'warn', lang: 'kt', line: /\.clickable\s*(\{|\(\s*\)|\(\s*onClick)/,
    msg: 'clickable with no role or label; pass role = Role.Button and onClickLabel, or use a Button' },

  // ---- React Native / Expo ----
  { id: 'rn-no-font-scaling', level: 'error', lang: 'js', line: /allowFontScaling\s*[=:]\s*\{?\s*false/,
    msg: 'turns off font scaling; text must grow with the system setting (at least 200%)' },
  { id: 'rn-low-font-cap', level: 'warn', lang: 'js', line: /maxFontSizeMultiplier\s*[=:]\s*\{?\s*([0-9.]+)/,
    test: (m) => Number(m[1]) > 0 && Number(m[1]) < 2,
    msg: 'caps font scaling under 2x; both platforms ask for text that can reach 200%' },
  { id: 'rn-raw-color', level: 'warn', lang: 'js', line: /['"]#[0-9A-Fa-f]{3,8}['"]|\brgba?\(\s*\d/,
    msg: 'hard-coded color: use colors[scheme] from the generated tokens.ts, so dark mode follows' },
  { id: 'rn-reduce-motion-never', level: 'warn', lang: 'js', line: /ReduceMotion\.Never/,
    msg: 'opts this animation out of the system Reduce Motion setting; keep it only for motion that carries meaning, and make it calm' },
  { id: 'rn-animated-no-reduce', level: 'warn', lang: 'js',
    file: (t) => has(t, /\bAnimated\.(timing|spring|decay|loop)\(/) && !has(t, /isReduceMotionEnabled|useReducedMotion|reduceMotionChanged/) ? [lineOf(t, t.search(/\bAnimated\.(timing|spring|decay|loop)\(/))] : [],
    msg: 'React Native\'s Animated ignores Reduce Motion; check AccessibilityInfo.isReduceMotionEnabled(), or use Reanimated, which follows it by default' },
  { id: 'rn-pressable-no-label', level: 'warn', lang: 'js',
    file: (t) => [...t.matchAll(/<(Pressable|TouchableOpacity|TouchableHighlight|TouchableWithoutFeedback)\b((?:=>|[^>])*)>/g)]
      .filter((m) => !/accessibilityRole|accessibilityLabel|aria-label|\brole=/.test(m[2])).map((m) => lineOf(t, m.index)),
    msg: 'a pressable with no accessibilityRole or label; VoiceOver and TalkBack can\'t say what it is' },
]

const langOf = (file) => {
  const ext = extname(file)
  if (ext === '.swift') return 'swift'
  if (ext === '.kt') return 'kt'
  if (['.tsx', '.jsx', '.ts', '.js'].includes(ext)) return 'js'
  return null
}

function walk(dir, root, expo, out) {
  for (const name of readdirSync(dir).sort()) {
    if (name.startsWith('.')) continue
    const p = join(dir, name)
    let s
    try { s = statSync(p) } catch { continue }
    if (s.isDirectory()) {
      if (SKIP_DIRS.has(name) && !(NATIVE_DIRS.has(name) && !expo)) continue
      walk(p, root, expo, out)
    } else if (s.isFile() && langOf(p) && s.size <= MAX_BYTES && !/\.(test|spec)\.|\.config\.|\.d\.ts$/.test(name)) out.push(p)
  }
  return out
}

export function checkApp(root) {
  const expo = existsSync(join(root, 'app.json')) || existsSync(join(root, 'app.config.ts')) || existsSync(join(root, 'app.config.js'))
  const files = walk(root, root, expo, [])
  const findings = []
  const counts = { swift: 0, kt: 0, js: 0 }
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    // Generated theme files hold the raw values on purpose.
    if (/Generated by showpiece/.test(text.slice(0, 300))) continue
    const lang = langOf(file)
    counts[lang]++
    const lines = text.split('\n')
    for (const rule of RULES.filter((r) => r.lang === lang)) {
      const hits = []
      if (rule.file) hits.push(...rule.file(text))
      if (rule.line) {
        lines.forEach((l, i) => {
          if (/^\s*(\/\/|\*|\/\*)/.test(l)) return
          const m = l.match(rule.line)
          if (!m) return
          if (rule.test && !rule.test(m)) return
          const around = lines.slice(Math.max(0, i - 3), i + 4).join('\n')
          if (rule.near && !rule.near.test(around)) return
          if (rule.unless && rule.unless.test(around)) return
          hits.push(i + 1)
        })
      }
      for (const line of hits) findings.push({ level: rule.level, rule: rule.id, file: relative(root, file), line, msg: rule.msg })
    }
  }
  return { findings, counts }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const argv = process.argv.slice(2)
  const dir = argv.find((a) => !a.startsWith('--'))
  if (!dir || !existsSync(dir) || !statSync(dir).isDirectory()) {
    console.error('Usage: node check-app.mjs <app dir> [--json]')
    process.exit(2)
  }
  const root = resolve(dir)
  const { findings, counts } = checkApp(root)
  if (argv.includes('--json')) console.log(JSON.stringify({ root, counts, findings }, null, 2))
  else {
    for (const f of findings) console.log(`${f.level.padEnd(5)} ${f.file}:${f.line}  ${f.msg}  [${f.rule}]`)
    const e = findings.filter((f) => f.level === 'error').length
    const read = Object.entries(counts).filter(([, n]) => n).map(([k, n]) => `${n} ${k === 'kt' ? 'Kotlin' : k === 'js' ? 'JS/TS' : 'Swift'}`).join(', ') || 'no source'
    console.log(`${read} files read, ${e} error${e === 1 ? '' : 's'}, ${findings.length - e} warning${findings.length - e === 1 ? '' : 's'}`)
  }
  process.exit(findings.some((f) => f.level === 'error') ? 1 : 0)
}
