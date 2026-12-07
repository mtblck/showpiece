import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdtempSync, cpSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'

const here = dirname(fileURLToPath(import.meta.url))
const checker = join(here, '..', 'check-design.mjs')

function run(dir) {
  try {
    return { code: 0, ...JSON.parse(execFileSync(process.execPath, [checker, dir, '--json'], { encoding: 'utf8' })) }
  } catch (e) {
    return { code: e.status, ...JSON.parse(e.stdout) }
  }
}
const has = (r, rule, re) => r.findings.some((f) => f.rule === rule && re.test(f.message))

test('a filled-in design passes', () => {
  const r = run(join(here, 'fixtures', 'good'))
  assert.equal(r.code, 0)
  assert.deepEqual(r.findings, [])
  assert.deepEqual(r.summary.platforms, ['mobile-web', 'ios', 'android'])
  assert.deepEqual(r.summary.modes, ['light', 'dark'])
  assert.equal(r.summary.tokens, 'design/tokens.json')
})

test('problems in DESIGN.md are each reported', () => {
  const r = run(join(here, 'fixtures', 'bad'))
  assert.equal(r.code, 1)
  assert.ok(has(r, 'section', /## Platforms/))
  assert.ok(has(r, 'brief', /Audience/))
  assert.ok(has(r, 'concept-card', /Signature on touch/))
  assert.ok(has(r, 'concept-card', /Motion verb/))
  assert.ok(has(r, 'concepts', /three concepts/))
  assert.ok(has(r, 'placeholder', /lorem ipsum/))
  assert.ok(has(r, 'genericness', /empty/))
  assert.deepEqual(r.summary.platforms, ['web', 'mobile-web', 'ios'])
})

test('problems in the tokens are each reported', () => {
  const r = run(join(here, 'fixtures', 'bad'))
  assert.ok(has(r, 'alias', /color\.missing/))
  assert.ok(!has(r, 'roles', /No color\.muted/), 'a broken muted token is reported as broken, not missing')
  assert.ok(has(r, 'dark-mode', /color\.ink has no dark value/))
  assert.ok(has(r, 'contrast', /ink on ground \(light\) is 2\.85:1/))
  assert.ok(has(r, 'contrast', /accent on ground/))
  assert.ok(has(r, 'type-size', /body text is 14px/))
  assert.ok(has(r, 'reflex-font', /Inter/))
  assert.ok(has(r, 'dynamic-type', /type\.body/))
  assert.ok(has(r, 'motion', /spring/))
})

test('a reflex font with a written reason is not flagged', () => {
  const dir = mkdtempSync(join(tmpdir(), 'design-'))
  cpSync(join(here, 'fixtures', 'bad'), dir, { recursive: true })
  writeFileSync(join(dir, 'DESIGN.md'), readFileSync(join(dir, 'DESIGN.md'), 'utf8') + '\nInter, because the brand guide requires it.\n')
  assert.ok(!has(run(dir), 'reflex-font', /Inter/))
})

test('a missing project is an error', () => {
  const dir = mkdtempSync(join(tmpdir(), 'design-'))
  const r = run(dir)
  assert.equal(r.code, 1)
  assert.ok(has(r, 'design-missing', /No DESIGN\.md/))
  assert.ok(has(r, 'tokens-missing', /No tokens file/))
})

test('the template tokens pass on their own', () => {
  const dir = mkdtempSync(join(tmpdir(), 'design-'))
  cpSync(join(here, 'fixtures', 'good'), dir, { recursive: true })
  cpSync(join(here, '..', '..', 'templates', 'tokens.json'), join(dir, 'design', 'tokens.json'))
  assert.equal(run(dir).code, 0)
})

test('a Tokens path that leaves the project is refused', () => {
  const dir = mkdtempSync(join(tmpdir(), 'design-'))
  cpSync(join(here, 'fixtures', 'good'), dir, { recursive: true })
  writeFileSync(join(dir, 'DESIGN.md'), readFileSync(join(dir, 'DESIGN.md'), 'utf8').replace('Tokens: `design/tokens.json`', 'Tokens: `../../outside.json`'))
  const r = run(dir)
  assert.equal(r.code, 1)
  assert.ok(has(r, 'tokens-path', /outside the project/))
  assert.equal(r.summary.tokens, 'design/tokens.json')
})

function withCarries(table) {
  const dir = mkdtempSync(join(tmpdir(), 'carries-'))
  cpSync(join(here, 'fixtures', 'good'), dir, { recursive: true })
  const p = join(dir, 'DESIGN.md')
  const design = readFileSync(p, 'utf8').replace(/## Carries[\s\S]*?(?=\n## )/, `## Carries\n\n${table}\n`)
  writeFileSync(p, design)
  return run(dir)
}

test('the Carries map is required and counted', () => {
  assert.equal(run(join(here, 'fixtures', 'good')).summary.carries, 3)
  const r = run(join(here, 'fixtures', 'bad'))
  assert.ok(has(r, 'carries', /no "## Carries" map/))
})

test('a concept that only lives in the hero is an error', () => {
  const r = withCarries('| Section | How | Through |\n|---|---|---|\n| Hero | the signature | motion |\n| Features | | |\n| Footer | — | |')
  assert.equal(r.code, 1)
  assert.ok(has(r, 'carries', /Only the hero/))
  assert.ok(has(r, 'carries', /"Features" carries nothing/))
})

test('palette and type alone are a warning, not a carrier', () => {
  const r = withCarries('| Section | How | Through |\n|---|---|---|\n| Hero | the signature | motion |\n| Week | each day a staff | component |\n| About | magenta headings | palette and type |')
  assert.ok(has(r, 'carries', /"About" is carried by palette and type alone/))
  assert.ok(!has(r, 'carries', /Only the hero/))
})
