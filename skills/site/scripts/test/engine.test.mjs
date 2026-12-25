import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { files } from '../engine.mjs'

const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'engine.mjs')
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' })

test('every import between the copied files resolves, on each stack, with and without GL', () => {
  for (const stack of ['core', 'next', 'astro']) for (const gl of [true, false]) {
    const out = files({ stack, gl })
    const have = new Set(out.map((f) => f.to))
    for (const f of out.filter((f) => /\.tsx?$/.test(f.to))) for (const m of f.body.matchAll(/from '(\.[^']*)'/g)) {
      const at = posix.join(posix.dirname(f.to), m[1])
      assert.ok(['.ts', '.tsx', '/index.ts'].some((e) => have.has(at + e)), `${stack}${gl ? ' with GL' : ''}: ${f.to} imports ${m[1]}`)
    }
    const index = out.find((f) => f.to === 'engine/index.ts').body
    assert.equal(/mountGL|\bogl\b/.test(index), gl)
  }
})

test('writes the files, keeps what the project changed, and replaces it with --force', () => {
  const dir = mkdtempSync(join(tmpdir(), 'engine-'))
  assert.equal(run(dir, '--stack', 'next', '--dry-run').status, 0)
  assert.ok(!existsSync(join(dir, 'src')))
  assert.equal(run(dir, '--stack', 'next').status, 0)
  assert.ok(existsSync(join(dir, 'src/engine/next.tsx')) && existsSync(join(dir, 'src/styles/engine.css')))
  assert.ok(!existsSync(join(dir, 'src/engine/gl')))
  const loader = join(dir, 'src/engine/loader.ts')
  writeFileSync(loader, '// mine\n')
  assert.match(run(dir, '--stack', 'next').stdout, /kept .*loader\.ts/)
  assert.equal(readFileSync(loader, 'utf8'), '// mine\n')
  run(dir, '--stack', 'next', '--force')
  assert.notEqual(readFileSync(loader, 'utf8'), '// mine\n')
})

test('refuses a missing project, an unknown stack and a source folder outside the project', () => {
  const dir = mkdtempSync(join(tmpdir(), 'engine-'))
  for (const args of [[join(dir, 'nope')], [dir, '--stack', 'vue'], [dir, '--src', '../out'], []]) assert.equal(run(...args).status, 2)
})
