import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe as say, tally } from '../picks.mjs';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), '../picks.mjs');
const s = (overall, design = overall) => ({ overall, design });

test('counts agreement only where both had a preference', () => {
  const t = tally([
    { pick: 'a', a: s(7.4), b: s(7.0) }, // agrees
    { pick: 'a', a: s(7.4, 8), b: s(7.8, 7) }, // against, though its Design score agrees
    { pick: 'b', a: s(7.0), b: s(7.1) }, // too close to call
    { pick: 'same', a: s(6), b: s(8) },
  ]);
  assert.deepEqual([t.agree, t.against, t.criticSame, t.personSame], [1, 1, 1, 1]);
  assert.deepEqual(t.byCategory.design, { agree: 3, of: 3 });
  assert.match(say(t), /1 of the 2 where both had a preference/);
  // Exactly 0.2 apart is a gain, whatever the floating point says.
  assert.equal(tally([{ pick: 'a', a: s(7.2), b: s(7.0) }]).agree, 1);
});

test('saves a pick between two rounds of a loop, and refuses what holds no scores', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'picks-'));
  fs.writeFileSync(path.join(dir, 'rounds.json'), JSON.stringify([s(6.5), s(7.1)]));
  fs.writeFileSync(path.join(dir, 'scores.json'), JSON.stringify({ critic: s(6.0) }));
  const run = (...a) => spawnSync(process.execPath, [script, ...a], { cwd: dir, encoding: 'utf8' });
  assert.equal(run('add', 'rounds.json#1', 'rounds.json#2', '--pick', 'a', '--why', 'calmer').status, 0);
  assert.equal(run('add', 'scores.json', 'rounds.json#2', '--pick', 'b').status, 0);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'design/picks.json'), 'utf8'));
  assert.equal(saved[0].why, 'calmer');
  assert.match(run('report').stdout, /agreed with the person on 1 of the 2/);
  assert.match(run('add', 'rounds.json#9', 'scores.json', '--pick', 'a').stderr, /no critic scores/);
  assert.equal(run('add', 'scores.json', '--pick', 'a').status, 1);
});
