import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { findings, report } from '../qa.mjs'

const clean = () => ({ errors: [], failed: [], desktop: { overflowX: false }, mobile: { overflowX: false, smallTargets: [], vitals: { lcpMs: 900, cls: 0, inpMs: 40 } }, a11y: { serious: 0, violations: [] }, reduced: { hiddenText: 0, moving: false } })

test('a clean site has nothing to fix', () => {
  const r = findings([{ page: 'home', report: clean() }], '\n1 pages crawled\n')
  assert.deepEqual([r.must, r.should], [[], []])
  assert.match(report(r, { url: 'http://x/', seconds: 9 }), /Nothing measured has to be fixed/)
})

test('what failed comes worst first, once each, with the pages it is on', () => {
  const bad = clean()
  bad.errors = ['[desktop] pageerror:\nboom']
  bad.mobile.overflowX = true
  bad.mobile.vitals.lcpMs = 5000
  bad.a11y = { serious: 1, violations: [{ id: 'color-contrast', impact: 'serious', count: 2 }, { id: 'region', impact: 'moderate', count: 1 }] }
  const audit = 'FAIL  /a/  missing <title>\nFAIL  /b/  missing <title>\nWARN  /a/  no canonical link\n'
  const drift = { findings: [{ level: 'error', view: 'desktop', message: 'text #123456 is in no color token' }, { level: 'warn', view: 'phone', message: 'small' }] }
  const r = findings([{ page: 'home', report: bad }, { page: 'about', report: bad }, { page: 'gone', report: null }], audit, drift)
  assert.deepEqual(r.must.map((f) => f.what).slice(0, 4), ['the page could not be shot', 'console errors', 'sideways scroll', 'missing <title>'])
  assert.deepEqual(r.must.filter((f) => f.what === 'missing <title>').map((f) => f.where), ['/a/, /b/'])
  const axe = r.must.find((f) => /accessibility/.test(f.what))
  assert.deepEqual([axe.where, axe.detail], ['home, about', 'color-contrast x2'])
  assert.ok(r.must.some((f) => /LCP 5000/.test(f.what)) && r.must.some((f) => /no color token/.test(f.what)))
  assert.ok(r.should.some((f) => f.what === 'no canonical link') && r.should.some((f) => f.what === 'small'))
  const md = report(r, { url: 'http://x/', seconds: 9 })
  assert.match(md, /console errors \(home, about\): \[desktop\] pageerror: boom/, 'one line per finding')
})

test('needs a running site', () => assert.equal(spawnSync(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), '..', 'qa.mjs'), 'dist']).status, 2))
