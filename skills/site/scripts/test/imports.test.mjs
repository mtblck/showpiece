// Every relative import in every skill's scripts points at a file that exists, dynamic imports included:
// `node --check` doesn't resolve them, and one that only runs in a rare command breaks unseen.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const skills = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

test('relative imports resolve', () => {
  let checked = 0
  for (const skill of readdirSync(skills)) {
    const dir = join(skills, skill, 'scripts')
    if (!existsSync(dir)) continue
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.mjs'))) {
      const file = join(dir, f)
      for (const m of readFileSync(file, 'utf8').matchAll(/(?:\bfrom\s+|\bimport\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) {
        checked++
        assert.ok(existsSync(resolve(dir, m[1])), `${skill}/scripts/${f} imports ${m[1]}, which does not exist`)
      }
    }
  }
  assert.ok(checked > 20, `only ${checked} imports found`)
})
