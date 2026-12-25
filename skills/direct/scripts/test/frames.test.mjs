// frames.mjs shoots each concept and the boards. The browser part is skipped where Playwright is missing.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { alike } from '../lib.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const run = (args) => spawnSync(process.execPath, [join(here, '..', 'frames.mjs'), ...args], { encoding: 'utf8', timeout: 120000 })
function hasPlaywright() {
  for (const from of [process.cwd() + '/', import.meta.url]) { try { createRequire(from).resolve('playwright'); return true } catch {} }
  try { createRequire(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/').resolve('playwright'); return true } catch { return false }
}
const c = (name, layout, signature, face, ground) => ({ name, layout, signature, face, ground })

test('concepts that share a layout, a signature, or a face on the same ground are called out', () => {
  assert.deepEqual(alike([c('a', 'index list', 'line draws', 'Archivo', [0, 0, 0]), c('b', 'one number', 'count', 'Archivo', [250, 250, 250])]), [])
  assert.match(alike([c('a', 'Index list', 'x', 'A', [0, 0, 0]), c('b', 'index-list', 'y', 'B', [255, 0, 0])])[0], /a and b share the layout rule/)
  assert.match(alike([c('a', 'l1', 'x', 'Archivo', [10, 10, 10]), c('b', 'l2', 'y', 'archivo', [20, 14, 12])])[0], /display face/)
})

test('shoots every concept, the boards and both orders of each pair', { skip: hasPlaywright() ? false : 'needs Playwright', timeout: 150000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'frames-'))
  cpSync(join(here, 'fixtures', 'good'), dir, { recursive: true })
  const r = run([dir])
  assert.equal(r.status, 0, r.stdout + r.stderr)
  const shots = join(dir, 'design/frames/shots')
  for (const f of ['a-desktop-hero', 'b-phone-echo', 'board-desktop', 'board-phone', 'pair-a-c', 'pair-c-a']) assert.ok(existsSync(join(shots, `${f}.png`)), f)
  assert.equal(JSON.parse(readFileSync(join(shots, 'frames.json'), 'utf8')).concepts[1].face, 'monospace')
  // A concept copied under another letter, with something from outside the project.
  const a = readFileSync(join(dir, 'design/frames/a.html'), 'utf8')
  writeFileSync(join(dir, 'design/frames/b.html'), a.replace('<h1>', '<img src="https://example.com/x.png" alt=""><h1 style="font-family:No Such Face">'))
  const twin = run([dir])
  assert.equal(twin.status, 1)
  assert.match(twin.stdout, /a and b share the layout rule/)
  assert.match(twin.stdout, /"No Such Face" didn't load/)
  const check = spawnSync(process.execPath, [join(here, '..', 'check-design.mjs'), dir], { encoding: 'utf8' })
  assert.match(check.stdout, /a\.html and b\.html share the layout rule/)
  assert.match(twin.stdout, /example\.com\/x\.png was not loaded/)
})

test('needs at least two frames', () => assert.equal(run([mkdtempSync(join(tmpdir(), 'frames-'))]).status, 2))
