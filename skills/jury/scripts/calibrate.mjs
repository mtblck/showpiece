#!/usr/bin/env node
// Calibration harness: measures the gap between the blind critic and real juries.
//   node calibrate.mjs report [runs.json] [--write [calibration.md]] [--include-original] [--json]
//     Reads the runs (default: ../references/calibration-runs.json), prints the offset per category
//     (mean, min, max, n), the developer-area gaps, and ranking warnings. --write replaces the block
//     between <!-- calibrate:start --> and <!-- calibrate:end --> in calibration.md (default: the
//     one next to the runs file). Nothing else in that file is touched.
//   node calibrate.mjs shoot [runs.json] [--only <host>] [--out .jury/calibration] [--quick] [--dry-run]
//     Runs shoot.mjs --crawl --nav and audit.mjs on each run's url, one site at a time, into
//     <out>/<host>/shots and <out>/<host>/audit.txt. Scoring stays with the skill: one fresh,
//     blind critic per site, never shown the runs file or calibration.md.
// report is zero-dependency; shoot needs what shoot.mjs needs (Playwright) and says so if it's missing.
// The runs file is untrusted data: it's parsed as JSON and its urls are only passed to the scripts.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const CATS = ['overall', 'design', 'usability', 'creativity', 'content'];
export const DEV = ['semantics', 'animations', 'accessibility', 'wpo', 'responsive', 'markup'];
const LABEL = { overall: 'Overall', design: 'Design', usability: 'Usability', creativity: 'Creativity', content: 'Content',
  semantics: 'Sem/SEO', animations: 'Anim', accessibility: 'A11y', wpo: 'WPO', responsive: 'Resp', markup: 'Markup' };
const AWARDS = ['sotd', 'hm', 'none'];

const isScore = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 10;

// Returns a list of problems; an empty list means the file is usable.
export function validate(data) {
  const errs = [];
  if (!data || !Array.isArray(data.runs)) return ['no "runs" array'];
  data.runs.forEach((r, i) => {
    const at = `runs[${i}]${r && r.site ? ` (${r.site})` : ''}`;
    if (!r || typeof r !== 'object') { errs.push(`${at}: not an object`); return; }
    if (typeof r.site !== 'string' || !r.site) errs.push(`${at}: missing site`);
    try { if (!/^https?:$/.test(new URL(r.url).protocol)) throw 0; } catch { errs.push(`${at}: url must be http(s)`); }
    if (!AWARDS.includes(r.award)) errs.push(`${at}: award must be one of ${AWARDS.join(', ')}`);
    if (!['showpiece', 'original'].includes(r.scripts)) errs.push(`${at}: scripts must be "showpiece" or "original"`);
    for (const [who, s] of [['jury', r.jury], ['critic', r.critic]]) {
      if (s === null && who === 'jury') continue;
      if (!s || typeof s !== 'object') { errs.push(`${at}: ${who} missing`); continue; }
      for (const c of CATS) if (!isScore(s[c])) errs.push(`${at}: ${who}.${c} must be a number from 0 to 10`);
      if (s.dev !== undefined) for (const d of DEV) if (s.dev[d] !== undefined && !isScore(s.dev[d])) errs.push(`${at}: ${who}.dev.${d} must be 0 to 10`);
    }
    if (r.award === 'sotd' && r.jury === null) errs.push(`${at}: a Site of the Day has published jury scores; add them`);
  });
  return errs;
}

const stat = (xs) => {
  if (!xs.length) return null;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return { mean: round(mean), min: round(Math.min(...xs)), max: round(Math.max(...xs)), n: xs.length };
};
const round = (n) => Math.round(n * 100) / 100;

// Gap = jury - critic, so a positive offset is what to add to the critic.
export function compute(data, { includeOriginal = false } = {}) {
  const used = data.runs.filter((r) => r.jury && r.critic && (includeOriginal || r.scripts === 'showpiece'));
  const gaps = (get) => used.map((r) => [get(r.jury), get(r.critic)]).filter(([j, c]) => isScore(j) && isScore(c)).map(([j, c]) => j - c);
  const offsets = Object.fromEntries(CATS.map((c) => [c, stat(gaps((s) => s[c]))]));
  const dev = Object.fromEntries(DEV.map((d) => [d, stat(gaps((s) => s.dev?.[d]))]));
  const perSite = used.map((r) => ({ site: r.site, award: r.award, scripts: r.scripts, gap: round(r.jury.overall - r.critic.overall) }));

  // Ranking check over every run with a critic score: a lower award shouldn't outscore a higher one.
  const rank = { sotd: 2, hm: 1, none: 0 };
  const warnings = [];
  const scored = data.runs.filter((r) => r.critic && (includeOriginal || r.scripts === 'showpiece'));
  for (const lo of scored) for (const hi of scored) {
    if (rank[lo.award] < rank[hi.award] && lo.critic.overall > hi.critic.overall) {
      warnings.push(`${lo.site} (${name(lo.award)}) scored ${lo.critic.overall} from the critic, above ${hi.site} (${name(hi.award)}) at ${hi.critic.overall}`);
    }
  }
  const spread = offsets.overall ? round(offsets.overall.max - offsets.overall.min) : null;
  return { runs: used.length, offsets, dev, perSite, warnings, spread, estimateOffset: offsets.overall ? round1(offsets.overall.mean) : null };
}
const round1 = (n) => Math.round(n * 10) / 10;
const name = (a) => ({ sotd: 'Site of the Day', hm: 'Honorable Mention', none: 'no award' }[a]);
const fmt = (n) => (n === null || n === undefined ? '' : n.toFixed(2));

export function markdown(result, { includeOriginal = false, date } = {}) {
  const o = result.offsets;
  if (!result.runs) return '_No runs with both jury and critic scores yet._';
  const lines = [];
  lines.push(`Generated by \`scripts/calibrate.mjs report --write\`${date ? ` on ${date}` : ''} from ` +
    `\`calibration-runs.json\`: ${result.runs} run${result.runs === 1 ? '' : 's'}` +
    `${includeOriginal ? ', the original author\'s included' : ' on Showpiece\'s scripts'}. ` +
    'Gap is jury minus critic, so a positive number is what the critic scored below the jury.', '');
  lines.push('| Category | Mean gap | Min | Max | Runs |', '|---|---|---|---|---|');
  for (const c of CATS) if (o[c]) lines.push(`| ${LABEL[c]} | ${fmt(o[c].mean)} | ${fmt(o[c].min)} | ${fmt(o[c].max)} | ${o[c].n} |`);
  const devRows = DEV.filter((d) => result.dev[d]);
  if (devRows.length) {
    lines.push('', '| Developer area | Mean gap | Min | Max | Runs |', '|---|---|---|---|---|');
    for (const d of devRows) lines.push(`| ${LABEL[d]} | ${fmt(result.dev[d].mean)} | ${fmt(result.dev[d].min)} | ${fmt(result.dev[d].max)} | ${result.dev[d].n} |`);
  }
  lines.push('', `**Jury estimate offset: +${result.estimateOffset.toFixed(1)}** (the mean overall gap, to one decimal).` +
    ` Overall spread across runs: ${fmt(result.spread)}.`);
  if (result.warnings.length) {
    lines.push('', 'Ranking warnings (the critic ordered these against their awards):');
    for (const w of result.warnings) lines.push(`- ${w}`);
  }
  return lines.join('\n');
}

const START = '<!-- calibrate:start -->';
const END = '<!-- calibrate:end -->';
export function replaceBlock(doc, body) {
  const a = doc.indexOf(START);
  const b = doc.indexOf(END);
  if (a < 0 || b < a) return null;
  return `${doc.slice(0, a + START.length)}\n${body}\n${doc.slice(b)}`;
}

function cli() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const flag = (f) => args.includes(f);
  const value = (f, d) => { const i = args.indexOf(f); return i > -1 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
  const valued = ['--write', '--only', '--out'];
  const positional = args.slice(1).filter((a, i, all) => !a.startsWith('--') && !valued.includes(all[i - 1]));
  const runsPath = path.resolve(positional[0] || path.join(here, '../references/calibration-runs.json'));

  if (!['report', 'shoot'].includes(cmd)) {
    console.error('usage: node calibrate.mjs report [runs.json] [--write [calibration.md]] [--include-original] [--json]\n' +
      '       node calibrate.mjs shoot [runs.json] [--only <host>] [--out dir] [--quick] [--dry-run]');
    process.exit(1);
  }
  let data;
  try { data = JSON.parse(fs.readFileSync(runsPath, 'utf8')); } catch (e) { console.error(`Can't read ${runsPath}: ${e.message}`); process.exit(1); }
  const errs = validate(data);
  if (errs.length) { console.error(`${runsPath}:\n  ${errs.join('\n  ')}`); process.exit(1); }

  if (cmd === 'report') {
    const includeOriginal = flag('--include-original');
    const result = compute(data, { includeOriginal });
    if (flag('--json')) { console.log(JSON.stringify(result, null, 2)); return; }
    const md = markdown(result, { includeOriginal, date: new Date().toISOString().slice(0, 10) });
    console.log(md);
    if (flag('--write')) {
      const target = path.resolve(value('--write', path.join(path.dirname(runsPath), 'calibration.md')));
      const doc = fs.readFileSync(target, 'utf8');
      const next = replaceBlock(doc, md);
      if (next === null) { console.error(`\nNo ${START} … ${END} block in ${target}; add one where the table belongs.`); process.exit(1); }
      fs.writeFileSync(target, next);
      console.error(`\nWrote the block in ${target}.`);
    }
    return;
  }

  // shoot
  const only = value('--only');
  const out = path.resolve(value('--out', '.jury/calibration'));
  const runs = data.runs.filter((r) => !only || new URL(r.url).hostname.replace(/^www\./, '') === only.replace(/^www\./, ''));
  if (!runs.length) { console.error(only ? `No run for ${only}.` : 'No runs.'); process.exit(1); }
  const seen = new Set();
  for (const r of runs) {
    const host = new URL(r.url).hostname.replace(/^www\./, '');
    if (seen.has(host)) continue;
    seen.add(host);
    const dir = path.join(out, host);
    const shootArgs = [path.join(here, 'shoot.mjs'), r.url, flag('--quick') ? '--quick' : '--crawl', '--nav', '--out', path.join(dir, 'shots')];
    const auditArgs = [path.join(here, 'audit.mjs'), r.url];
    console.log(`\n${r.site}: ${r.url} → ${dir}`);
    if (flag('--dry-run')) { console.log(`  node ${shootArgs.join(' ')}\n  node ${auditArgs.join(' ')} > ${path.join(dir, 'audit.txt')}`); continue; }
    fs.mkdirSync(dir, { recursive: true });
    const t0 = Date.now();
    const shot = spawnSync(process.execPath, shootArgs, { stdio: 'inherit' });
    if (shot.status !== 0) { console.error(`  shoot.mjs exited ${shot.status}; skipping the audit for ${host}.`); continue; }
    const audit = spawnSync(process.execPath, auditArgs, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    fs.writeFileSync(path.join(dir, 'audit.txt'), audit.stdout || '');
    // audit.mjs exits 1 on any FAIL, which is a finding, not a broken run.
    if (audit.status > 1 || audit.status === null) console.error(`  audit.mjs failed: ${(audit.stderr || '').trim().split('\n').pop()}`);
    console.log(`  done in ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  if (!flag('--dry-run')) console.log('\nNext: one fresh, blind critic per site (references/quality-bar.md, "Critic brief"), then add its scores to the runs file and run `calibrate.mjs report --write`.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) cli();
