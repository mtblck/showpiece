// drift.mjs and the helpers in extract-lib.mjs, from style.json files extract.mjs read off the fixture pages
// (fixtures/site: index.html is built on tokens.json, drift.html adds an off-system promo). Zero-dependency.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { flatten, resolveAll } from '../lib.mjs'
import { drift, draftTokens, sizeAt, cleanFamily, bezier, pool, genericOf } from '../extract-lib.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const site = join(here, 'fixtures', 'site')
const read = (f) => JSON.parse(readFileSync(join(site, f), 'utf8'))
const tokens = () => resolveAll(flatten(read('tokens.json')))
const run = (args) => spawnSync(process.execPath, [join(here, '..', 'drift.mjs'), ...args], { encoding: 'utf8' })

test('a build made from its tokens has no drift', () => {
  const r = drift(read('style-good.json'), tokens())
  assert.deepEqual(r.findings, [])
  assert.deepEqual(r.summary.families, ['switzer'])
})

test('an off-system font, size, color, radius, duration and easing are each reported once', () => {
  const r = drift(read('style-drift.json'), tokens())
  const rules = (level) => r.findings.filter((f) => f.level === level).map((f) => `${f.rule} ${f.view}`)
  assert.deepEqual(rules('error'), ['font desktop', 'type-scale desktop', 'color desktop', 'type-scale phone'])
  assert.ok(r.findings.some((f) => f.rule === 'color' && /#ff6a00/.test(f.message)))
  for (const rule of ['radius', 'duration', 'easing']) assert.equal(r.findings.filter((f) => f.rule === rule).length, 1, rule)
  assert.ok(r.findings.some((f) => f.rule === 'easing' && /default "ease"/.test(f.message)))
  assert.ok(r.findings.some((f) => f.rule === 'type-size' && f.view === 'phone' && /at 390px/.test(f.message)))
})

test('the CLI exits 1 on drift, 0 without, 2 on missing input', () => {
  assert.equal(run([join(site, 'style-good.json'), '--tokens', join(site, 'tokens.json')]).status, 0)
  const bad = run([join(site, 'style-drift.json'), '--tokens', join(site, 'tokens.json'), '--json'])
  assert.equal(bad.status, 1)
  assert.ok(JSON.parse(bad.stdout).findings.length > 4)
  assert.equal(run([join(site, 'nothing.json'), '--tokens', join(site, 'tokens.json')]).status, 2)
})

test('a draft from the page round-trips to the template values and shows no drift', () => {
  const style = read('style-good.json')
  const draft = draftTokens(style)
  const t = draft.type
  assert.equal(t.display.$value.fontSize.value, 40.1)
  assert.equal(t.display.$extensions.showpiece.webMax.value, 200)
  assert.equal(t.title.$value.fontSize.value, 28)
  assert.equal(t.body.$value.fontSize.value, 17)
  assert.equal(t.label.$value.fontSize.value, 13)
  assert.equal(draft.color.ground.$value.hex, '#f4f4f2')
  assert.equal(draft.color.ink.$value.hex, '#0e0e0d')
  assert.equal(draft.color.muted.$value.hex, '#5a5a57')
  assert.equal(draft.color.accent.$value.hex, '#1f3cff')
  assert.equal(draft.color.onAccent.$value.hex, '#ffffff')
  assert.equal(draft.color.ground.$extensions.showpiece.dark.hex, '#0e0e0d')
  assert.deepEqual(draft.font.display.$value, ['Switzer', 'sans-serif'])
  assert.equal(draft.radius.control.$value.value, 999)
  assert.deepEqual(draft.motion.ease.main.$value, [0.16, 1, 0.3, 1])
  assert.deepEqual(drift(style, resolveAll(flatten(draft))).findings, [])
})

test('helpers', () => {
  assert.equal(sizeAt(40, 200, 360), 40)
  assert.equal(sizeAt(40, 200, 1440), 200)
  assert.equal(sizeAt(40, 200, 2000), 200)
  assert.equal(Math.round(sizeAt(40, 200, 390) * 10) / 10, 44.4)
  assert.equal(sizeAt(13, 13, 900), 13)
  assert.equal(cleanFamily('__Inter_d65c78'), 'Inter')
  assert.equal(cleanFamily('__Inter_Fallback_d65c78'), 'Inter')
  assert.equal(cleanFamily('"Space Grotesk"'), 'Space Grotesk')
  assert.deepEqual(bezier('cubic-bezier(0.16, 1, 0.3, 1)'), [0.16, 1, 0.3, 1])
  assert.deepEqual(bezier('ease-out'), [0, 0, 0.58, 1])
  assert.equal(bezier('linear(0, 1)'), null)
  assert.equal(pool({ views: [] }, 'desktop'), null)
  assert.equal(genericOf('"Times New Roman"'), 'serif')
  assert.equal(genericOf('Switzer, system-ui, sans-serif'), 'sans-serif')
  assert.equal(genericOf('"IBM Plex Sans", serif'), 'serif')
  assert.equal(genericOf('JetBrains Mono'), 'monospace')
})
