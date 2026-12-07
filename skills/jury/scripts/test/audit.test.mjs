// Adapted from juliobsz/skills tests/audit/check.mjs (MIT, see NOTICE); the mobile web cases are new.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const audit = join(here, '..', 'audit.mjs')
const run = (dir, ...extra) => {
  try { return { out: execFileSync(process.execPath, [audit, dir, ...extra], { encoding: 'utf8', stdio: 'pipe' }), status: 0 } }
  catch (e) { return { out: e.stdout || '', status: e.status } }
}
const parse = (out) => out.split('\n').map((l) => l.match(/^(FAIL|WARN)\s+(\S+)\s+(.*)$/)).filter(Boolean).map((m) => ({ level: m[1], where: m[2], msg: m[3] }))

test('reads quoted, unquoted and bare attributes the way a browser does', () => {
  const { out, status } = run(join(here, 'fixtures', 'site'))
  const f = parse(out)
  const has = (where, msg) => f.some((x) => x.where === where && x.msg.startsWith(msg))
  for (const where of ['/', '/quoted/']) {
    assert.deepEqual(f.filter((x) => x.where === where && !x.msg.startsWith('only ') && !x.msg.startsWith('no theme-color')).map((x) => x.msg), [], where)
  }
  for (const msg of ['<html> has no lang', 'missing meta description', 'missing viewport meta', 'no canonical link', 'missing og:image', 'no favicon link', 'JSON-LD does not parse']) assert.ok(has('/bare/', msg), msg)
  assert.match(out, /^3 pages crawled/m)
  assert.ok(!has('site', 'og:image'))
  assert.equal(status, 1)
  assert.equal(run(join(here, 'fixtures', 'site'), '--max', '2').status, 0)
})

test('mobile web: blocked zoom, notch without safe areas, 100vh heroes', () => {
  const { out, status } = run(join(here, 'fixtures', 'mobile'))
  const f = parse(out)
  assert.equal(status, 1)
  assert.ok(f.some((x) => x.level === 'FAIL' && /viewport blocks zoom/.test(x.msg)))
  assert.ok(f.some((x) => x.where === 'site' && /viewport-fit=cover .* no env\(safe-area-inset/.test(x.msg)))
  assert.ok(f.some((x) => x.where === 'site' && /100vh \(\.hero\)/.test(x.msg)), 'the .hero rule is flagged')
  assert.ok(!f.some((x) => /\.fixed/.test(x.msg)), 'a vh line followed by a dvh fallback is not flagged')
  assert.ok(f.some((x) => /no theme-color/.test(x.msg)))
})
