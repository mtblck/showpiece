#!/usr/bin/env node
// Records which of two versions of a site a person preferred, and how often the critic agreed.
//   node picks.mjs add <a> <b> --pick a|b|same [--why "..."] [--file design/picks.json]
//     <a> and <b> are each a critic's JSON (critic.json, or scores.json from score.mjs --write), or one
//     round of a build loop: .shots/rounds.json#2. Ask the person before they see the scores.
//   node picks.mjs report [--file design/picks.json] [--json]
// The critic's side is the higher overall; a difference under 0.2 counts as no preference, because blind
// passes on the same evidence move that much. The file stays in the project. Zero-dependency.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATS, isScore } from './fit.mjs';
import { MIN_GAIN } from './score.mjs';

const prefers = (a, b) => (Math.abs(a - b) < MIN_GAIN - 1e-9 ? 'same' : a > b ? 'a' : 'b');

export function readScores(ref) {
  const [, file, round] = /^(.*?)(?:#(\d+))?$/.exec(ref);
  let data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (round !== undefined) data = Array.isArray(data) ? data[Number(round) - 1] : undefined;
  const scores = data?.critic || data;
  if (!isScore(scores?.overall)) throw new Error(`${ref} holds no critic scores (an "overall" from 0 to 10)`);
  return Object.fromEntries(CATS.filter((c) => isScore(scores[c])).map((c) => [c, scores[c]]));
}

// agree and against count only pairs where both the person and the critic had a preference.
export function tally(picks) {
  const out = { picks: picks.length, agree: 0, against: 0, criticSame: 0, personSame: 0, byCategory: {} };
  for (const p of picks) {
    if (p.pick === 'same') { out.personSame++; continue; }
    const c = prefers(p.a.overall, p.b.overall);
    if (c === 'same') out.criticSame++; else if (c === p.pick) out.agree++; else out.against++;
    for (const k of CATS.slice(1)) {
      if (!isScore(p.a[k]) || !isScore(p.b[k]) || p.a[k] === p.b[k]) continue;
      const row = (out.byCategory[k] ||= { agree: 0, of: 0 });
      row.of++;
      if ((p.a[k] > p.b[k] ? 'a' : 'b') === p.pick) row.agree++;
    }
  }
  return out;
}

export function describe(t) {
  if (!t.picks) return 'No picks yet.';
  const both = t.agree + t.against;
  const lines = [`${t.picks} pick${t.picks === 1 ? '' : 's'}. ` + (both ? `The critic agreed with the person on ${t.agree} of the ${both} where both had a preference.` : 'None where both the person and the critic had a preference.')];
  if (t.criticSame) lines.push(`On ${t.criticSame} the critic's scores were too close to call (under ${MIN_GAIN} apart).`);
  if (t.personSame) lines.push(`On ${t.personSame} the person had no preference.`);
  for (const [k, r] of Object.entries(t.byCategory)) lines.push(`  ${k}: ${r.agree} of ${r.of}`);
  if (both && both < 10) lines.push('Under 10 comparisons this says little about the critic. The person\'s pick decides either way.');
  return lines.join('\n');
}

const isPick = (p) => p && ['a', 'b', 'same'].includes(p.pick) && isScore(p.a?.overall) && isScore(p.b?.overall);

function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const opt = (k) => { const i = args.indexOf(k); return i > -1 ? args[i + 1] : undefined; };
  const file = path.resolve(opt('--file') || 'design/picks.json');
  const refs = args.filter((a, i) => !a.startsWith('--') && !['--pick', '--why', '--file'].includes(args[i - 1]));
  let picks = [];
  if (fs.existsSync(file)) {
    try { picks = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { picks = null; }
    if (!Array.isArray(picks) || !picks.every(isPick)) throw new Error(`${file} is not a picks file`);
  }
  if (cmd === 'report') { const t = tally(picks); console.log(args.includes('--json') ? JSON.stringify(t, null, 2) : describe(t)); return; }
  if (cmd !== 'add' || refs.length !== 2 || !['a', 'b', 'same'].includes(opt('--pick'))) throw new Error('usage: node picks.mjs add <a.json> <b.json> --pick a|b|same [--why "..."] | report   [--file design/picks.json]');
  picks.push({ date: new Date().toISOString().slice(0, 10), pick: opt('--pick'), ...(opt('--why') ? { why: opt('--why') } : {}), a: readScores(refs[0]), b: readScores(refs[1]) });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(picks, null, 2) + '\n');
  console.log(`Saved to ${path.relative(process.cwd(), file)}.\n${describe(tally(picks))}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { try { main(); } catch (e) { console.error(e.message); process.exit(1); } }
