// extract.mjs reads the fixture site at three views and drafts tokens. Skipped where Playwright's Chromium is
// missing (CI has none); the argument checks run everywhere.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const site = join(here, 'fixtures', 'site')
const script = join(here, '..', 'extract.mjs')
function hasPlaywright() {
  for (const from of [process.cwd() + '/', import.meta.url]) { try { createRequire(from).resolve('playwright'); return true } catch {} }
  try { createRequire(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/').resolve('playwright'); return true } catch { return false }
}
const run = (args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 150000 })

test('reads a build folder and its pages, and drafts tokens', { skip: hasPlaywright() ? false : 'needs Playwright', timeout: 180000 }, () => {
  const out = mkdtempSync(join(tmpdir(), 'extract-'))
  const r = run([site, '--pages', '/drift.html', '--out', out, '--tokens', join(out, 'draft', 'tokens.json')])
  assert.equal(r.status, 0, r.stderr)
  const style = JSON.parse(readFileSync(join(out, 'style.json'), 'utf8'))
  assert.deepEqual(style.pages, ['/', '/drift.html'])
  assert.deepEqual(style.views.map((v) => v.view), ['desktop', 'desktop', 'phone', 'phone', 'desktop-dark', 'desktop-dark'])
  const desk = style.views[0]
  assert.ok(desk.text.some((t) => t.family === 'Switzer' && t.size === 200 && t.weight === 700))
  assert.equal(desk.background, '#f4f4f2')
  assert.equal(style.views[4].background, '#0e0e0d')
  assert.ok(desk.sections.length >= 3)
  assert.match(readFileSync(join(out, 'style.md'), 'utf8'), /## desktop \(1440 px\)/)
  assert.ok(readdirSync(out).includes('desktop-1.png'))
  const draft = JSON.parse(readFileSync(join(out, 'draft', 'tokens.json'), 'utf8'))
  assert.ok(draft.color.accent && draft.type.body)
})

test('refuses an existing tokens file, a missing page and another origin', () => {
  const out = mkdtempSync(join(tmpdir(), 'extract-'))
  const existing = join(out, 'tokens.json')
  writeFileSync(existing, '{}')
  let r = run([join(site, 'index.html'), '--tokens', existing])
  assert.equal(r.status, 2)
  assert.match(r.stderr, /never replaces/)
  r = run([join(out, 'nothing.html')])
  assert.equal(r.status, 2)
  r = run(['https://a.example/', '--pages', 'https://b.example/'])
  assert.equal(r.status, 2)
  assert.match(r.stderr, /another site/)
})
