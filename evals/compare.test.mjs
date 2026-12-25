import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pickFrames, tally } from './compare.mjs';

test('a brief counts only when both orders agree', () => {
  const key = { 'x-1': { left: 'before', right: 'after' }, 'x-2': { left: 'after', right: 'before' }, 'y-1': { left: 'after', right: 'before' }, 'y-2': { left: 'before', right: 'after' }, 'z-1': { left: 'after', right: 'before' }, 'z-2': { left: 'before', right: 'after' } };
  const t = tally({ 'x-1': 'right', 'x-2': 'left', 'y-1': 'left', 'y-2': 'left', 'z-1': 'left' }, key);
  assert.deepEqual(t.rows.map((r) => r.winner), ['after', 'tie', 'missing']);
  assert.deepEqual([t.after, t.before, t.ties, t.missing], [1, 0, 1, 1]);
});

test('picks a few frames, and copes with a page that does not scroll', () => {
  assert.deepEqual(pickFrames(['d-01-hero.png', 'd-02-scroll.png', 'd-03-scroll.png', 'd-04-scroll.png', 'm-01-hero.png', 'm-02-scroll.png', 'k-01.png']), ['d-01-hero.png', 'd-03-scroll.png', 'd-04-scroll.png', 'm-01-hero.png', 'm-02-scroll.png']);
  assert.deepEqual(pickFrames(['d-01-hero.png', 'm-01-hero.png']), ['d-01-hero.png', 'm-01-hero.png']);
});

test('five briefs with an id each', () => {
  const briefs = JSON.parse(fs.readFileSync(new URL('./briefs.json', import.meta.url), 'utf8'));
  assert.equal(new Set(briefs.map((b) => b.id)).size, 5);
  assert.ok(briefs.every((b) => /^[a-z-]+$/.test(b.id) && b.prompt.length > 100 && b.tests));
});
