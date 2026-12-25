import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { mkdtempSync, cpSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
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
  assert.ok(has(r, 'precedents', /No "## Precedents" section/))
  assert.ok(has(r, 'profile', /Field:/))
  assert.ok(has(r, 'profile', /Compared with:/))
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

test('rows are weighted lead or echo, with a few leads', () => {
  const good = run(join(here, 'fixtures', 'good'))
  assert.equal(good.summary.leads, 2)
  assert.equal(good.summary.echoes, 1)
  assert.ok(!has(good, 'carries', /Weight|lead/))
  const head = '| Section | How | Through | Weight |\n|---|---|---|---|\n'
  const row = (n, w) => `| ${n} | its own move | layout | ${w} |`
  const heavy = withCarries(head + ['Hero', 'Work', 'Process', 'Proof', 'Footer'].map((n) => row(n, 'lead')).join('\n'))
  assert.ok(has(heavy, 'carries', /5 of 5 rows lead/))
  const thin = withCarries(head + [row('Hero', 'lead'), row('Work', 'echo'), row('Process', 'echo'), row('Footer', 'echo')].join('\n'))
  assert.ok(has(thin, 'carries', /Only one row leads/))
  const missing = withCarries(head + [row('Hero', 'lead'), row('Work', ''), row('Footer', 'big')].join('\n'))
  assert.equal(missing.code, 1)
  assert.ok(has(missing, 'carries', /"Work" has no weight/))
  assert.ok(has(missing, 'carries', /"Footer" has no weight/))
  const echoFirst = withCarries(head + [row('Hero', 'echo'), row('Work', 'lead'), row('Footer', 'echo')].join('\n'))
  assert.ok(has(echoFirst, 'carries', /opens the site as an echo/))
  const old = withCarries('| Section | How | Through |\n|---|---|---|\n| Hero | the signature | motion |\n| Week | a staff | component |\n| Footer | a mark | copy |')
  assert.ok(has(old, 'carries', /no "Weight" column/))
})

function withWireframes(html, designEdit = (d) => d) {
  const dir = mkdtempSync(join(tmpdir(), 'wireframes-'))
  cpSync(join(here, 'fixtures', 'good'), dir, { recursive: true })
  if (html !== null) writeFileSync(join(dir, 'design', 'wireframes.html'), html)
  else rmSync(join(dir, 'design', 'wireframes.html'))
  writeFileSync(join(dir, 'DESIGN.md'), designEdit(readFileSync(join(dir, 'DESIGN.md'), 'utf8')))
  return run(dir)
}
const frame = (name, family, extra = '') => `<section data-section="${name}" data-family="${family}" data-carrier="a line -> down" ${extra}></section>`

test('wireframes are required and counted', () => {
  const good = run(join(here, 'fixtures', 'good'))
  assert.equal(good.summary.wireframes, 'design/wireframes.html')
  assert.equal(good.summary.frames, 3)
  const r = withWireframes(null)
  assert.equal(r.code, 1)
  assert.ok(has(r, 'wireframes', /No wireframes at design\/wireframes\.html/))
})

test('every Carries row needs a wireframe with a family and a carrier', () => {
  const r = withWireframes(`<section data-section="Today" data-family="" data-carrier="a line"></section>
<section data-section="Week ahead" data-family="Index list"></section>
${frame('Settings', 'List')}`)
  assert.equal(r.code, 1)
  assert.ok(has(r, 'wireframes', /"Today" has no data-family/))
  assert.ok(has(r, 'wireframes', /"Week ahead" has no data-carrier/))
  assert.ok(has(r, 'wireframes', /"Swim times" is in the Carries map but has no wireframe/))
  assert.ok(has(r, 'wireframes', /"Settings" is wireframed but not in the Carries map/))
  assert.ok(!has(r, 'wireframes', /"Today" is in the Carries map/), 'a parenthetical in the Carries name still matches')
})

test('web sections need a phone composition and a new family each', () => {
  const r = withWireframes([
    frame('Today', 'Poster', 'data-page="home" data-phone="stacked"'),
    frame('Week ahead', 'poster', 'data-page="home"'),
    frame('Swim times', 'Poster', 'data-page="swims" data-phone="one band"'),
  ].join('\n'))
  assert.equal(r.code, 1)
  assert.ok(has(r, 'wireframes', /"Week ahead" is a web section with no data-phone/))
  assert.ok(has(r, 'wireframes', /"Week ahead" repeats the poster family of "Today" on the home page/))
  assert.ok(!has(r, 'wireframes', /"Swim times" repeats/), 'the same family on another page is fine')
})

test('app screens may share a pattern and need no phone line', () => {
  const r = withWireframes([frame('Today', 'List'), frame('Week ahead', 'List'), frame('Swim times', 'List')].join('\n'))
  assert.equal(r.code, 0)
  assert.deepEqual(r.findings, [])
})

test('template placeholders and paths outside the project are errors', () => {
  const r = withWireframes(frame('{{Hero}}', '{{Poster}}'))
  assert.ok(has(r, 'placeholder', /wireframes/))
  const out = withWireframes('', (d) => d.replace('Tokens:', 'Wireframes: ../elsewhere.html\nTokens:'))
  assert.ok(has(out, 'wireframes', /points outside the project/))
})

test('only the first name in a font stack counts as a family', () => {
  const dir = mkdtempSync(join(tmpdir(), 'design-'))
  cpSync(join(here, 'fixtures', 'good'), dir, { recursive: true })
  const file = join(dir, 'design', 'tokens.json')
  const tokens = JSON.parse(readFileSync(file, 'utf8'))
  let i = 0
  const walk = (o) => {
    for (const v of Object.values(o)) if (v && typeof v === 'object') {
      if (v.$value?.fontFamily) v.$value.fontFamily = i++ % 2 ? ['Archivo', 'Arial Narrow', 'Helvetica', 'sans-serif'] : ['Host Grotesk', 'Segoe UI', 'Arial', 'sans-serif']
      walk(v)
    }
  }
  walk(tokens)
  assert.ok(i >= 2)
  writeFileSync(file, JSON.stringify(tokens))
  assert.ok(!has(run(dir), 'families', /font families/))
})
