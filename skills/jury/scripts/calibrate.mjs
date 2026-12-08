#!/usr/bin/env node
// Calibration harness: measures the gap between the blind critic and real juries.
//   node calibrate.mjs report [runs.json] [--write [calibration.md]] [--include-original] [--json]
//     Reads the runs (default: ../references/calibration-runs.json), prints the offset per category
//     (mean, min, max, n), the developer-area gaps, and ranking warnings. --write replaces the block
//     between <!-- calibrate:start --> and <!-- calibrate:end --> in calibration.md (default: the
//     one next to the runs file). Nothing else in that file is touched.
//   node calibrate.mjs shoot [runs.json] [--only <host>] [--out .jury/calibration] [--sites 2] [--resume]
//                           [--limit 20] [--quick] [--dry-run]
//     Shoots every run's url into <out>/<host>/shots and audits it into <out>/<host>/audit.txt, --sites
//     at a time. The throttled phone passes then run one site at a time with nothing else going, so
//     their timings hold. <out>/manifest.json keeps one entry per site: its state (shot, failed or
//     unscorable), how long it took, what verify.mjs found, and a hash of the capture scripts and of
//     the evidence. --resume skips sites already shot with the same scripts; a site that failed gets
//     one more try in the same run; --limit is the minutes a site may take per step (20).
//     Scoring stays with the skill: one fresh, blind critic per site, never shown the runs file or
//     calibration.md.
// A run can carry several blind critic passes in "critics": [...]; the run's critic score is then the
// median per category, and the overall is the weighted sum of those medians. Optional per run or per
// pass: "model" (the model that scored it; an offset measured with one model doesn't carry to another),
// "rubric" and "shoot" (hashes or versions of the rubric and capture scripts).
// report is zero-dependency; shoot needs what shoot.mjs needs (Playwright) and says so if it's missing.
// The runs file is untrusted data: it's parsed as JSON and its urls are only passed to the scripts.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyDir } from './verify.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const CATS = ['overall', 'design', 'usability', 'creativity', 'content'];
export const DEV = ['semantics', 'animations', 'accessibility', 'wpo', 'responsive', 'markup'];
const LABEL = { overall: 'Overall', design: 'Design', usability: 'Usability', creativity: 'Creativity', content: 'Content',
  semantics: 'Sem/SEO', animations: 'Anim', accessibility: 'A11y', wpo: 'WPO', responsive: 'Resp', markup: 'Markup' };
const AWARDS = ['sotm', 'sotd', 'hm', 'none'];
export const WEIGHTS = { design: 0.4, usability: 0.3, creativity: 0.2, content: 0.1 };
// Fewer scored sites than this and a fitted line is noise: the flat offset stays.
export const MIN_FOR_LINE = 8;
// A site scored within this many days of its award is still likely the one the jury saw.
export const FRESH_DAYS = 35;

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
    const passes = r.critics === undefined ? [] : Array.isArray(r.critics) ? r.critics : null;
    if (passes === null || (r.critics !== undefined && !passes.length)) errs.push(`${at}: critics must be a list with at least one pass`);
    for (const k of ['model', 'rubric', 'shoot']) if (r[k] !== undefined && typeof r[k] !== 'string') errs.push(`${at}: ${k} must be text`);
    const scored = [['jury', r.jury], ...(passes && passes.length ? passes.map((c, n) => [`critics[${n}]`, c]) : [['critic', r.critic]])];
    for (const [who, s] of scored) {
      if (s === null && who === 'jury') continue;
      if (!s || typeof s !== 'object') { errs.push(`${at}: ${who} missing`); continue; }
      for (const c of CATS) if (!isScore(s[c])) errs.push(`${at}: ${who}.${c} must be a number from 0 to 10`);
      if (s.dev !== undefined) for (const d of DEV) if (s.dev[d] !== undefined && !isScore(s.dev[d])) errs.push(`${at}: ${who}.dev.${d} must be 0 to 10`);
    }
    if (r.award === 'sotd' && r.jury === null) errs.push(`${at}: a Site of the Day has published jury scores; add them`);
    if (r.award === 'sotm' && r.jury === null) errs.push(`${at}: a Site of the Month has published jury scores; add them`);
  });
  return errs;
}

const stat = (xs) => {
  if (!xs.length) return null;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return { mean: round(mean), min: round(Math.min(...xs)), max: round(Math.max(...xs)), n: xs.length };
};
const round = (n) => Math.round(n * 100) / 100;

const median = (xs) => { const a = [...xs].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const weighted = (s) => Object.entries(WEIGHTS).reduce((a, [c, w]) => a + w * s[c], 0);

// A run's critic score: the one in "critic", or the median per category of the passes in "critics".
export function criticOf(r) {
  const passes = Array.isArray(r?.critics) ? r.critics.filter((c) => c && typeof c === 'object') : [];
  if (!passes.length) return r?.critic || null;
  const out = {};
  for (const c of Object.keys(WEIGHTS)) out[c] = median(passes.map((p) => p[c]));
  out.overall = round(weighted(out));
  const dev = {};
  for (const d of DEV) { const xs = passes.map((p) => p.dev?.[d]).filter(isScore); if (xs.length) dev[d] = median(xs); }
  if (Object.keys(dev).length) out.dev = dev;
  return out;
}

const days = (r) => { const d = (Date.parse(r.scored) - Date.parse(r.date)) / 86400000; return Number.isFinite(d) ? Math.round(d) : null; };

// Three ways to turn a critic score into a jury estimate, each fitted on `train` ([{ jury, critic }]):
//   offset: critic overall + the mean overall gap.
//   line:   a least-squares line per category (jury = a + b * critic), then the weighted sum.
//   mean:   the mean jury overall, whatever the critic said. Not an estimator, a yardstick: a method
//           that can't beat it on sites left out has learned nothing from the critic.
// A constant offset per category would add nothing: the overall is a weighted sum, so those offsets sum
// to the flat one.
function fitOffset(train) { const o = mean(train.map((t) => t.jury.overall - t.critic.overall)); return (c) => c.overall + o; }
function fitMean(train) { const m = mean(train.map((t) => t.jury.overall)); return () => m; }
function fitLine(train) {
  const per = {};
  for (const c of Object.keys(WEIGHTS)) {
    const xs = train.map((t) => t.critic[c]); const ys = train.map((t) => t.jury[c]);
    const mx = mean(xs); const my = mean(ys);
    const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
    const b = sxx ? xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / sxx : 0;
    per[c] = { a: my - b * mx, b };
  }
  const predict = (c) => Object.entries(WEIGHTS).reduce((a, [k, w]) => a + w * (per[k].a + per[k].b * c[k]), 0);
  predict.per = per;
  return predict;
}
const hasCats = (s) => Object.keys(WEIGHTS).every((c) => isScore(s?.[c]));
// Mean absolute error on each site when it is left out of the fit.
function leaveOneOut(pairs, fit) {
  if (pairs.length < 3) return null;
  return round(mean(pairs.map((p, i) => Math.abs(p.jury.overall - fit(pairs.filter((_, j) => j !== i))(p.critic)))));
}

// Gap = jury - critic, so a positive offset is what to add to the critic.
export function compute(data, { includeOriginal = false } = {}) {
  const mine = (r) => includeOriginal || r.scripts === 'showpiece';
  const used = data.runs.filter((r) => r.jury && criticOf(r) && mine(r)).map((r) => ({ ...r, critic: criticOf(r) }));
  const gaps = (get) => used.map((r) => [get(r.jury), get(r.critic)]).filter(([j, c]) => isScore(j) && isScore(c)).map(([j, c]) => j - c);
  const offsets = Object.fromEntries(CATS.map((c) => [c, stat(gaps((s) => s[c]))]));
  const dev = Object.fromEntries(DEV.map((d) => [d, stat(gaps((s) => s.dev?.[d]))]));
  const perSite = used.map((r) => ({ site: r.site, award: r.award, scripts: r.scripts, gap: round(r.jury.overall - r.critic.overall) }));

  // Ranking check over every run with a critic score: a lower award shouldn't outscore a higher one.
  const rank = { sotm: 3, sotd: 2, hm: 1, none: 0 };
  const warnings = [];
  const scored = data.runs.filter((r) => criticOf(r) && mine(r)).map((r) => ({ ...r, critic: criticOf(r) }));
  let pairs = 0; let ordered = 0;
  for (const lo of scored) for (const hi of scored) {
    if (rank[lo.award] >= rank[hi.award]) continue;
    pairs++;
    if (lo.critic.overall < hi.critic.overall) ordered++;
    if (lo.critic.overall > hi.critic.overall) {
      warnings.push(`${lo.site} (${name(lo.award)}) scored ${lo.critic.overall} from the critic, above ${hi.site} (${name(hi.award)}) at ${hi.critic.overall}`);
    }
  }
  const spread = offsets.overall ? round(offsets.overall.max - offsets.overall.min) : null;

  // How well each method predicts a site it hasn't seen.
  const full = used.filter((r) => hasCats(r.jury) && hasCats(r.critic));
  const error = { offset: leaveOneOut(used, fitOffset), mean: leaveOneOut(used, fitMean), line: full.length >= MIN_FOR_LINE && full.length === used.length ? leaveOneOut(full, fitLine) : null };
  const method = error.line !== null && error.line < error.offset ? 'line' : 'offset';
  const line = method === 'line' ? Object.fromEntries(Object.entries(fitLine(full).per).map(([c, { a, b }]) => [c, { a: round(a), b: round(b) }])) : null;

  // Swing: how far the overall moves between blind passes on the same evidence.
  const swings = scored.filter((r) => Array.isArray(r.critics) && r.critics.length > 1)
    .map((r) => { const xs = r.critics.map((c) => (hasCats(c) ? weighted(c) : c.overall)).filter(isScore); return Math.max(...xs) - Math.min(...xs); });
  const swing = swings.length ? { mean: round(mean(swings)), max: round(Math.max(...swings)), sites: swings.length } : null;

  // Old sites drift from what the jury saw: the gap on fresh captures against the rest.
  const aged = used.map((r) => ({ d: days(r), gap: r.jury.overall - r.critic.overall })).filter((x) => x.d !== null);
  const fresh = aged.filter((x) => x.d <= FRESH_DAYS); const old = aged.filter((x) => x.d > FRESH_DAYS);
  const age = fresh.length && old.length ? { fresh: { n: fresh.length, gap: round(mean(fresh.map((x) => x.gap))) }, old: { n: old.length, gap: round(mean(old.map((x) => x.gap))) } } : null;
  const models = [...new Set(scored.flatMap((r) => [r.model, ...(r.critics || []).map((c) => c.model)]).filter((m) => typeof m === 'string'))];

  return { runs: used.length, offsets, dev, perSite, warnings, spread, estimateOffset: offsets.overall ? round1(offsets.overall.mean) : null,
    error, method, line, swing, age, models, ranking: pairs ? { pairs, ordered, share: round(ordered / pairs) } : null };
}

// The jury estimate for one critic score, by the method that did best on sites left out.
export function estimate(critic, data, opts) {
  const r = compute(data, opts);
  if (!critic || !isScore(critic.overall) || r.estimateOffset === null) return null;
  const byLine = r.method === 'line' && hasCats(critic);
  const value = byLine ? Object.entries(WEIGHTS).reduce((a, [c, w]) => a + w * (r.line[c].a + r.line[c].b * critic[c]), 0) : critic.overall + r.estimateOffset;
  return { estimate: round1(value), method: byLine ? 'line' : 'offset', offset: r.estimateOffset, error: byLine ? r.error.line : r.error.offset, baseline: r.error.mean, runs: r.runs, spread: r.spread, models: r.models };
}
const round1 = (n) => Math.round(n * 10) / 10;
const name = (a) => ({ sotm: 'Site of the Month', sotd: 'Site of the Day', hm: 'Honorable Mention', none: 'no award' }[a]);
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
  const e = result.error;
  if (e && e.offset !== null) {
    lines.push('', `**Error on a site left out of the fit** (mean, in points): flat offset ${fmt(e.offset)}` +
      `${e.line !== null ? `, a line per category ${fmt(e.line)}` : ''}, and ${fmt(e.mean)} for answering the mean jury score whatever the critic said. ` +
      (Math.min(e.offset, e.line ?? Infinity) < e.mean ? `The estimate uses ${result.method === 'line' ? 'the line per category' : 'the flat offset'}.`
        : 'Until a method beats that last number, the estimate says little about where a winner falls among winners.') +
      (e.line === null ? ` A line per category is fitted from ${MIN_FOR_LINE} scored sites.` : ''));
  }
  if (result.swing) lines.push('', `**Swing between blind passes on the same evidence:** ${fmt(result.swing.mean)} on average, ${fmt(result.swing.max)} at most, over ${result.swing.sites} site${result.swing.sites === 1 ? '' : 's'}.`);
  if (result.age) lines.push('', `**Age of the capture:** gap ${fmt(result.age.fresh.gap)} on ${result.age.fresh.n} site${result.age.fresh.n === 1 ? '' : 's'} scored within ${FRESH_DAYS} days of the award, ${fmt(result.age.old.gap)} on ${result.age.old.n} scored later.`);
  if (result.ranking) lines.push('', `**Ranking:** ${result.ranking.ordered} of ${result.ranking.pairs} pairs of sites with different awards are in the right order (${Math.round(result.ranking.share * 100)}%).`);
  if (result.models.length) lines.push('', `Scored by: ${result.models.join(', ')}.`);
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

export const hostOf = (u) => new URL(u).hostname.replace(/^www\./, '');
const sha = (parts) => { const h = crypto.createHash('sha256'); for (const p of parts) h.update(p); return h.digest('hex').slice(0, 12); };

// A hash of the scripts that make the evidence: when it changes, earlier captures are stale.
export function scriptsHash(dir = here) {
  return sha(['shoot.mjs', 'loader.mjs', 'browser.mjs', 'audit.mjs'].map((f) => { try { return fs.readFileSync(path.join(dir, f)); } catch { return ''; } }));
}
// A hash of one site's evidence: every report and the audit by content, every frame by name and size.
// A critic's result is only good for the evidence hash it was scored on.
export function evidenceHash(siteDir) {
  const parts = [];
  const walk = (d, rel) => {
    let names; try { names = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of names.sort((x, y) => (x.name < y.name ? -1 : 1))) {
      if (e.name.startsWith('.')) continue;
      const f = path.join(d, e.name); const r = `${rel}/${e.name}`;
      if (e.isDirectory()) walk(f, r);
      else if (/\.(json|txt)$/.test(e.name)) parts.push(r, fs.readFileSync(f));
      else parts.push(`${r}:${fs.statSync(f).size}`);
    }
  };
  walk(siteDir, '');
  return parts.length ? sha(parts) : null;
}

function run(args, { limitMs, capture = false } = {}) {
  return new Promise((done) => {
    const child = spawn(process.execPath, args, { stdio: ['ignore', capture ? 'pipe' : 'ignore', 'pipe'] });
    let stdout = ''; let stderr = '';
    if (capture) child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-4000); });
    const timer = limitMs ? setTimeout(() => { stderr += `\nstopped after ${Math.round(limitMs / 60000)} min`; child.kill('SIGKILL'); }, limitMs) : null;
    child.on('error', (e) => { clearTimeout(timer); done({ status: null, stdout, stderr: e.message }); });
    child.on('close', (status) => { clearTimeout(timer); done({ status, stdout, stderr }); });
  });
}
const lastLine = (t) => String(t || '').trim().split('\n').pop().slice(0, 200);

// Shoots the runs into <out>/<host>/, a few sites side by side, then every throttled phone alone.
// `exec(args, { limitMs, capture })` runs a script and resolves to { status, stdout, stderr }; tests pass their own.
export async function runBatch({ runs, out, sites = 2, resume = false, quick = false, dryRun = false, limitMs = 20 * 60000, exec = run, log = console.log, scripts = here }) {
  const manifestPath = path.join(out, 'manifest.json');
  let manifest = { sites: {} };
  if (!dryRun) {
    fs.mkdirSync(out, { recursive: true });
    try { const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); if (m && typeof m.sites === 'object' && m.sites) manifest = { sites: m.sites }; } catch {}
  }
  const hash = scriptsHash(scripts);
  manifest.scripts = hash;
  const save = () => { if (!dryRun) fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n'); };

  const todo = [];
  const seen = new Set();
  for (const r of runs) {
    const host = hostOf(r.url);
    if (seen.has(host)) continue;
    seen.add(host);
    const was = manifest.sites[host];
    if (resume && was && was.state !== 'failed' && was.scripts === hash) { log(`${r.site}: already ${was.state === 'shot' ? 'shot' : 'tried (not scorable)'} with these scripts, skipped`); continue; }
    todo.push({ host, site: r.site, url: r.url, dir: path.join(out, host) });
  }
  const shootArgs = (t, phase) => [path.join(scripts, 'shoot.mjs'), t.url, quick ? '--quick' : '--crawl', '--nav', '--out', path.join(t.dir, 'shots'), '--phase', phase];
  if (dryRun) {
    for (const t of todo) log(`${t.site}: ${t.url} → ${t.dir}\n  node ${shootArgs(t, 'desktop').join(' ')}\n  node ${path.join(scripts, 'audit.mjs')} ${t.url} > ${path.join(t.dir, 'audit.txt')}\n  node ${shootArgs(t, 'phone').join(' ')}`);
    return manifest;
  }

  const entry = (t) => manifest.sites[t.host];
  const tries = new Map();
  const fail = (t, why) => { Object.assign(entry(t), { state: 'failed', error: why }); log(`  ${t.site}: failed, ${why}`); save(); };
  // Desktop, hover, keyboard and motion passes plus the audit: a few sites at a time.
  const desktop = async (t) => {
    fs.mkdirSync(t.dir, { recursive: true });
    manifest.sites[t.host] = { site: t.site, url: t.url, state: 'shooting', scripts: hash, started: new Date().toISOString() };
    tries.set(t.host, (tries.get(t.host) || 0) + 1);
    save();
    const t0 = Date.now();
    log(`${t.site}: ${t.url}`);
    const shot = await exec(shootArgs(t, 'desktop'), { limitMs });
    if (shot.status !== 0) { fail(t, `shoot.mjs: ${lastLine(shot.stderr) || `exit ${shot.status}`}`); return false; }
    const audit = await exec([path.join(scripts, 'audit.mjs'), t.url], { limitMs, capture: true });
    fs.writeFileSync(path.join(t.dir, 'audit.txt'), audit.stdout || '');
    // audit.mjs exits 1 on any FAIL, which is a finding, not a broken run.
    if (audit.status === null || audit.status > 1) entry(t).auditError = lastLine(audit.stderr) || `exit ${audit.status}`;
    entry(t).desktopSeconds = Math.round((Date.now() - t0) / 1000);
    save();
    return true;
  };
  // The throttled phone: one site at a time, nothing else running.
  const phone = async (t) => {
    const t0 = Date.now();
    const shot = await exec(shootArgs(t, 'phone'), { limitMs });
    if (shot.status !== 0) { fail(t, `shoot.mjs --phase phone: ${lastLine(shot.stderr) || `exit ${shot.status}`}`); return false; }
    const v = verifyDir(path.join(t.dir, 'shots'));
    let pages = null;
    try { pages = JSON.parse(fs.readFileSync(path.join(t.dir, 'shots', 'summary.json'), 'utf8')).length; } catch {}
    Object.assign(entry(t), { state: v.ok ? 'shot' : 'unscorable', phoneSeconds: Math.round((Date.now() - t0) / 1000), pages,
      problems: v.problems, warnings: v.warnings, evidence: evidenceHash(t.dir), finished: new Date().toISOString() });
    delete entry(t).error;
    entry(t).seconds = (entry(t).desktopSeconds || 0) + entry(t).phoneSeconds;
    log(`  ${t.site}: ${v.ok ? 'shot' : `not scorable (${v.problems[0]})`} in ${entry(t).seconds} s`);
    save();
    return true;
  };
  const round = async (list) => {
    const queue = [...list]; const ready = [];
    await Promise.all(Array.from({ length: Math.min(sites, queue.length) }, async () => {
      for (let t; (t = queue.shift());) if (await desktop(t)) ready.push(t);
    }));
    for (const t of list) if (ready.includes(t)) await phone(t);
  };
  await round(todo);
  // One more try for what failed: a slow host or a dropped connection often passes the second time.
  const again = todo.filter((t) => entry(t)?.state === 'failed' && tries.get(t.host) < 2);
  if (again.length) { log(`\nTrying ${again.length} failed site${again.length === 1 ? '' : 's'} once more`); await round(again); }
  return manifest;
}

function cli() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const flag = (f) => args.includes(f);
  const value = (f, d) => { const i = args.indexOf(f); return i > -1 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
  const valued = ['--write', '--only', '--out', '--sites', '--limit'];
  const positional = args.slice(1).filter((a, i, all) => !a.startsWith('--') && !valued.includes(all[i - 1]));
  const runsPath = path.resolve(positional[0] || path.join(here, '../references/calibration-runs.json'));

  if (!['report', 'shoot'].includes(cmd)) {
    console.error('usage: node calibrate.mjs report [runs.json] [--write [calibration.md]] [--include-original] [--json]\n' +
      '       node calibrate.mjs shoot [runs.json] [--only <host>] [--out dir] [--sites n] [--resume] [--limit min] [--quick] [--dry-run]');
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
  const runs = data.runs.filter((r) => !only || hostOf(r.url) === only.replace(/^www\./, ''));
  if (!runs.length) { console.error(only ? `No run for ${only}.` : 'No runs.'); process.exit(1); }
  const sites = Math.max(1, Math.min(4, parseInt(value('--sites', '2'), 10) || 1));
  const limit = Math.max(1, parseInt(value('--limit', '20'), 10) || 20);
  runBatch({ runs, out, sites, resume: flag('--resume'), quick: flag('--quick'), dryRun: flag('--dry-run'), limitMs: limit * 60000 }).then((m) => {
    if (flag('--dry-run')) return;
    const all = Object.values(m.sites);
    const n = (st) => all.filter((x) => x.state === st).length;
    console.log(`\n${n('shot')} shot, ${n('unscorable')} not scorable, ${n('failed')} failed. The manifest is ${path.join(out, 'manifest.json')}.`);
    console.log('Next: one fresh, blind critic per site marked shot (references/quality-bar.md, "Critic brief"), then add its scores to the runs file and run `calibrate.mjs report --write`.');
  }).catch((e) => { console.error(e.message); process.exit(1); });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) cli();
