import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { spring, springCurve, contrast, parseColor, camel } from '../lib.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const gen = join(here, '..', 'tokens.mjs')
const template = join(here, '..', '..', 'templates', 'tokens.json')
const print = (target, file = template, extra = []) => execFileSync(process.execPath, [gen, file, '--stdout', target, ...extra], { encoding: 'utf8' })

test('writes all four targets', () => {
  const out = mkdtempSync(join(tmpdir(), 'tokens-'))
  execFileSync(process.execPath, [gen, template, '--out', out, '--package', 'com.acme.theme'], { encoding: 'utf8' })
  for (const f of ['tokens.css', 'Tokens.swift', 'Tokens.kt', 'tokens.ts']) assert.ok(existsSync(join(out, f)), f)
  assert.match(readFileSync(join(out, 'Tokens.kt'), 'utf8'), /^package com\.acme\.theme$/m)
})

test('CSS: fluid type from 360 to 1440 px, dark mode, springs as linear()', () => {
  const css = print('css')
  assert.match(css, /--type-display-size: clamp\(2\.5rem, [-\d.]+rem \+ [\d.]+vw, 12\.5rem\);/)
  assert.match(css, /--type-label-size: 0\.813rem;/)
  assert.match(css, /--type-display-tracking: -0\.04em;/)
  assert.match(css, /--type-body-family: var\(--font-text\);/)
  assert.match(css, /--color-line: #0e0e0d24;/)
  assert.match(css, /@media \(prefers-color-scheme: dark\)/)
  assert.match(css, /:root\[data-theme="dark"\] \{\n  --color-ground: #0e0e0d;/)
  assert.match(css, /--duration-quick: 180ms;/)
  assert.match(css, /--ease-out: cubic-bezier\(0\.16, 1, 0\.3, 1\);/)
  assert.match(css, /--spring-snap: linear\(0, [^)]*, 1\);/)
  assert.match(css, /--spring-snap-duration: \d+ms;/)
})

test('SwiftUI: dynamic colors, Dynamic Type styles, springs', () => {
  const swift = print('swift')
  assert.match(swift, /static let ground = Color\(light: 0xF4F4F2, 1, dark: 0x0E0E0D, 1\)/)
  assert.match(swift, /static let display = TextStyleToken\(family: "Switzer", size: 40, weight: \.bold, lineHeight: 0\.92, tracking: -1\.6, relativeTo: \.largeTitle\)/)
  assert.match(swift, /static let snap: Animation = \.spring\(duration: 0\.35, bounce: 0\.2\)/)
  assert.match(swift, /static func out\(duration: Double\) -> Animation \{ \.timingCurve\(0\.16, 1, 0\.3, 1, duration: duration\) \}/)
})

test('Compose: Material color schemes, fonts from res, springs', () => {
  const kt = print('kotlin')
  assert.match(kt, /val LightScheme: ColorScheme = lightColorScheme\(\n\s+background = Colors\.ground,\n\s+surface = Colors\.ground,/)
  assert.match(kt, /primary = DarkColors\.accent/)
  assert.match(kt, /onPrimary = Colors\.onAccent/)
  assert.match(kt, /val line = Color\(0x240E0E0D\)/)
  assert.match(kt, /val text = FontFamily\(Font\(R\.font\.switzer_regular, FontWeight\(400\)\), Font\(R\.font\.switzer_medium, FontWeight\(500\)\)\)/)
  assert.match(kt, /val body = TextStyle\(fontFamily = Fonts\.text, fontWeight = FontWeight\(400\), fontSize = 17\.sp, lineHeight = 25\.5\.sp, letterSpacing = \(0\)\.em\)/)
  assert.match(kt, /fun <T> settle\(\): SpringSpec<T> = spring\(dampingRatio = 1f, stiffness = 157\.9f\)/)
  assert.match(kt, /const val quickMs = 180/)
})

test('React Native: both modes and withSpring configs', () => {
  const ts = print('ts')
  assert.match(ts, /light: \{\n    ground: '#f4f4f2',/)
  assert.match(ts, /dark: \{\n    ground: '#0e0e0d',/)
  assert.match(ts, /snap: \{ mass: 1, stiffness: 322\.3, damping: 28\.72 \}/)
  assert.match(ts, /body: \{ fontFamily: "Switzer", fontSize: 17, lineHeight: 25\.5, letterSpacing: 0, fontWeight: '400' \}/)
})

test('a broken alias stops the run and writes nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tokens-'))
  const file = join(dir, 'tokens.json')
  writeFileSync(file, JSON.stringify({ color: { $type: 'color', ink: { $value: '{color.nope}' } } }))
  const out = join(dir, 'out')
  assert.throws(() => execFileSync(process.execPath, [gen, file, '--out', out], { encoding: 'utf8', stdio: 'pipe' }), (e) => e.status === 1 && /color\.nope/.test(e.stderr))
  assert.ok(!existsSync(out))
})

test('spring math matches SwiftUI Spring(duration:bounce:)', () => {
  const s = spring(0.5, 0)
  assert.ok(Math.abs(s.stiffness - (2 * Math.PI / 0.5) ** 2) < 1e-9)
  assert.equal(s.dampingRatio, 1)
  assert.ok(Math.abs(spring(0.5, 0.3).dampingRatio - 0.7) < 1e-12)
  const bouncy = springCurve(0.5, 0.3)
  assert.ok(Math.max(...bouncy.points) > 1, 'a bouncy spring overshoots')
  const calm = springCurve(0.5, 0)
  assert.ok(Math.max(...calm.points) <= 1, 'a critically damped spring does not')
  assert.equal(calm.points[0], 0)
  assert.equal(calm.points.at(-1), 1)
})

test('contrast and names', () => {
  assert.equal(+contrast(parseColor('#000'), parseColor('#fff')).toFixed(2), 21)
  assert.equal(camel('on-accent'), 'onAccent')
  assert.equal(camel('2xl'), 'n2xl')
})

const writeTokens = (obj) => {
  const dir = mkdtempSync(join(tmpdir(), 'tokens-'))
  const file = join(dir, 'tokens.json')
  writeFileSync(file, JSON.stringify(obj))
  return file
}
const fails = (file, extra, re) => assert.throws(
  () => execFileSync(process.execPath, [gen, file, '--stdout', 'kotlin', ...extra], { encoding: 'utf8', stdio: 'pipe' }),
  (e) => e.status === 1 && re.test(e.stderr),
)

test('values that would break out of generated code are refused', () => {
  fails(writeTokens({ font: { $type: 'fontFamily', text: { $value: ['Evil"); exit(1); //'] } } }), [], /font family/)
  fails(writeTokens({ font: { $type: 'fontFamily', text: { $value: ['Ok'], $extensions: { showpiece: { android: { fonts: [{ res: 'R.font.a); boom(', weight: 400 }] } } } } } }), [], /android font/)
  fails(template, ['--package', 'com.acme; import evil'], /--package/)
})

test('keywords are escaped and colliding names are refused', () => {
  const file = writeTokens({ space: { $type: 'dimension', in: { $value: { value: 4, unit: 'px' } }, default: { $value: { value: 8, unit: 'px' } } } })
  assert.match(print('swift', file), /static let `in`: CGFloat = 4/)
  assert.match(print('swift', file), /static let `default`: CGFloat = 8/)
  assert.match(print('kotlin', file), /val `in` = 4\.dp/)
  fails(writeTokens({ motion: { duration: { $type: 'duration', quick: { $value: { value: 100, unit: 'ms' } } }, spring: { $type: 'duration', quick: { $value: { value: 300, unit: 'ms' }, $extensions: { showpiece: { bounce: 0 } } } } } }), [], /both become Motion\.quick/)
})

test('generic CSS families stay unquoted inside typography', () => {
  const file = writeTokens({ type: { $type: 'typography', body: { $value: { fontFamily: ['Switzer', 'system-ui', 'sans-serif'], fontSize: { value: 16, unit: 'px' }, fontWeight: 400, letterSpacing: { value: 0, unit: 'px' }, lineHeight: 1.5 } } } })
  assert.match(print('css', file), /--type-body-family: "Switzer", system-ui, sans-serif;/)
})
