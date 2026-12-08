// wireframes.mjs shoots a full page and one crop per section at each width. Skipped where Playwright's
// Chromium is missing (CI has none).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, readdirSync, writeFileSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const script = join(here, '..', 'wireframes.mjs')
function hasPlaywright() {
  for (const from of [process.cwd() + '/', import.meta.url]) { try { createRequire(from).resolve('playwright'); return true } catch {} }
  try { createRequire(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/').resolve('playwright'); return true } catch { return false }
}
const run = (args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 120000 })

test('shoots each section at 1440 and 390 px', { skip: hasPlaywright() ? false : 'needs Playwright', timeout: 150000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'wf-'))
  cpSync(join(here, 'fixtures', 'good'), dir, { recursive: true })
  const out = join(dir, 'shots')
  const r = run([dir, '--out', out])
  assert.equal(r.status, 0, r.stderr)
  assert.deepEqual(readdirSync(out).sort(), [
    'desktop-01-today.png', 'desktop-02-week-ahead.png', 'desktop-03-swim-times.png', 'desktop.png',
    'phone-01-today.png', 'phone-02-week-ahead.png', 'phone-03-swim-times.png', 'phone.png',
  ])
})

test('refuses a missing file or a path outside the project', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wf-'))
  assert.equal(run([dir]).status, 2)
  writeFileSync(join(dir, 'DESIGN.md'), 'Wireframes: ../outside.html\n')
  const r = run([dir])
  assert.equal(r.status, 2)
  assert.match(r.stderr, /outside the project/)
})
