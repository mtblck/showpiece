import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { auc, compare, lineup, parse, pickAnchors, pool, prompt, report } from './anchors.mjs';

const score = (n) => ({ overall: n, design: n, usability: n, creativity: n, content: n });
const run = (i, award) => ({ site: `S${i}`, url: `https://s${i}.test/`, award, scripts: 'showpiece', critic: score(award === 'sotd' ? 7 : 6) });
const runs = Array.from({ length: 12 }, (_, i) => run(i, i % 2 ? 'none' : 'sotd'));
const manifest = { sites: Object.fromEntries(runs.map((r, i) => [`s${i}.test`, { state: i === 11 ? 'unscorable' : 'shot', pages: i === 4 ? 1 : 3, warnings: [] }])) };
const verdict = (names) => `why\n${JSON.stringify({ pairs: names.map((stronger) => ({ stronger, by: 2 })) })}`;

test('anchors come from clean captures by position, two of each kind', () => {
  const sites = pool(runs, manifest);
  assert.equal(sites.length, 11);
  const a = pickAnchors(sites);
  assert.deepEqual(a.map((s) => s.won), [true, true, false, false]);
  assert.ok(!a.some((s) => s.host === 's4.test'));
  // A score can't move them.
  assert.deepEqual(pickAnchors(pool(runs.map((r) => ({ ...r, critic: score(1) })), manifest)).map((s) => s.host), a.map((s) => s.host));
});

test('verdicts turn into the candidate\'s points in both orders', () => {
  assert.deepEqual(parse(verdict(['site-1', 'site-3', 'site-1', 'site-5']), 1), [2, -2, 2, -2]);
  assert.deepEqual(parse(verdict(['site-5', 'site-2', 'site-5', 'site-4']), 2), [2, -2, 2, -2]);
  assert.equal(parse(verdict(['site-2', 'site-2', 'site-1', 'site-1']), 1), null, 'a site outside its pair');
  assert.equal(parse('no line', 1), null);
  assert.deepEqual(lineup('me', ['a', 'b'], 1), ['me', 'a', 'b']);
  assert.deepEqual(lineup('me', ['a', 'b'], 2), ['b', 'a', 'me']);
  assert.match(prompt(2), /site-4 and site-5/);
});

test('auc counts ties half', () => {
  assert.equal(auc([{ won: true, k: 1 }, { won: false, k: 1 }], 'k'), 0.5);
  assert.equal(auc([{ won: true, k: 1 }], 'k'), null);
});

test('a run bills only the named plan, hides site names, reuses passes and stops on a limit', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anchors-'));
  const sites = pool(runs, manifest); const anchors = pickAnchors(sites).map((s) => s.host);
  for (const s of sites) {
    const home = path.join(dir, s.host, 'pack', 'home'); fs.mkdirSync(home, { recursive: true });
    fs.writeFileSync(path.join(dir, s.host, 'pack', 'summary.json'), '[{"page":"home"}]');
    fs.writeFileSync(path.join(home, 'd-01-hero.png'), s.host);
  }
  let asked = 0; const who = () => ({ plan: 'max' }); const quiet = () => {};
  const ask = async (args, { cwd }) => {
    asked++;
    assert.ok(!sites.some((s) => cwd.includes(s.host) || args[1].includes(s.host)));
    const seen = [1, 2, 3, 4, 5].map((n) => fs.readFileSync(path.join(cwd, `site-${n}`, '1.png'), 'utf8'));
    const first = !anchors.includes(seen[0]); const host = first ? seen[0] : seen[4];
    const won = sites.find((s) => s.host === host).won; const me = first ? 'site-1' : 'site-5';
    return { status: 0, stderr: '', stdout: JSON.stringify({ result: verdict([0, 1, 2, 3].map((i) => (won ? me : `site-${first ? i + 2 : i + 1}`))) }) };
  };
  const base = { dir, sites, anchors, model: 'm', who, log: quiet };
  await assert.rejects(compare({ ...base, account: 'team', ask }), /billed/);
  await assert.rejects(compare({ ...base, account: 'max', model: undefined, ask }), /--model/);
  assert.equal(asked, 0);
  const res = await compare({ ...base, account: 'max', ask });
  assert.equal(asked, 14);
  const r = report(sites, anchors, res);
  assert.equal(r.side, 1); assert.equal(r.plain, 1); assert.equal(r.switch, false); assert.equal(r.sameVerdict, 1);
  await compare({ ...base, account: 'max', ask });
  assert.equal(asked, 14, 'kept passes are reused');
  let n = 0;
  const no = await compare({ ...base, model: 'other', account: 'max', parallel: 1, ask: async () => { n++; return { status: 1, stdout: '', stderr: "You've hit your usage limit" }; } });
  assert.equal(n, 1); assert.ok(no.every((x) => !x.points));
  fs.rmSync(dir, { recursive: true, force: true });
});
