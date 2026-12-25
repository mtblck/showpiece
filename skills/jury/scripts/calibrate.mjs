#!/usr/bin/env node
// Calibration harness: measures the gap between the blind critic and real juries.
//   node calibrate.mjs report [runs.json] [--write [calibration.md]] [--include-original] [--json]
//     Reads the runs (default: ../references/calibration-runs.json), prints the offset per category
//     (mean, min, max, n), the developer-area gaps, and ranking warnings. --write replaces the block
//     between <!-- calibrate:start --> and <!-- calibrate:end --> in calibration.md (default: the
//     one next to the runs file). Nothing else in that file is touched.
//   node calibrate.mjs shoot [runs.json] [--only <host>] [--out .jury/calibration] [--sites 2] [--resume]
//                           [--redo] [--limit 20] [--quick] [--dry-run]
//     Shoots every run's url into <out>/<host>/shots and audits it into <out>/<host>/audit.txt, --sites
//     at a time. The throttled phone passes then run one site at a time with nothing else going, so
//     their timings hold. <out>/manifest.json keeps one entry per site: its state (shot, failed or
//     unscorable), how long it took, what verify.mjs found, and a hash of the capture scripts and of
//     the evidence. --resume skips sites already shot with the same scripts, and a site a stopped run
//     left part way gets only its phone when its desktop step had finished, or starts over; a site
//     that failed gets one more try in the same run; --limit is the minutes a site may take per step
//     (20), not a number of sites. --dry-run reads the manifest, so with --resume it lists what is left.
//     --resume --redo also shoots again the sites an earlier run could not score, for a run that lost
//     its connection part way.
//     Scoring stays with the skill: one fresh, blind critic per site, never shown the runs file or
//     calibration.md.
//   node calibrate.mjs critic [runs.json] [--out .jury/calibration] [--passes 3] [--parallel 4] [--pack]
//                            [--only <host>] [--model <id>] --account <plan> [--apply] [--dry-run]
//     Scores every site the manifest marks shot, --passes fresh blind critics each, --parallel at a
//     time, through headless Claude Code (`claude -p`), the way the skill's own critic runs. Each critic
//     works inside the site's folder with a copy of the rubric and the brief from quality-bar.md, and can
//     read nothing else: not this file's runs, not calibration.md. --pack builds a critic pack first
//     (pack.mjs) and uses the pack brief. A pass is kept in <out>/<host>/critics/pass-N.json with its
//     model, seconds, tokens and the hashes of the evidence and brief it read, and is reused while those
//     hashes hold. --apply writes the passes into the runs file as "critics". Every pass is billed to the
//     login the `claude` CLI holds, so the run first prints that login's plan from `claude auth status`
//     (never its email or organization) and stops unless --account names the same plan. It also stops
//     asking as soon as the account refuses a pass (a spend or usage limit, a sign-in error). Needs the `claude` CLI,
//     signed in: a person's own machine has that, a cloud session's container does not.
//   node calibrate.mjs add <awwwards.com/sites/... url | saved page.html> [runs.json] [--award sotm]
//     Reads one award page and adds the site to the runs file (or updates it): name, live URL, award,
//     award date and, for a Site of the Day or Month, the jury's ten scores. One page per call; put a
//     pause between calls. The run has no critic score until it is shot and scored. --award overrides
//     the award read from the page (a Site of the Month's page can read as a Site of the Day).
// A run can carry several blind critic passes in "critics": [...]; the run's critic score is then the
// median per category, and the overall is the weighted sum of those medians. Optional per run or per
// pass: "model" (the model that scored it; an offset measured with one model doesn't carry to another),
// "rubric" and "shoot" (hashes or versions of the rubric and capture scripts).
// report is zero-dependency; shoot needs what shoot.mjs needs (Playwright) and says so if it's missing.
// The runs file is untrusted data: it's parsed as JSON and its urls are only passed to the scripts.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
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
    // A run without "critic" or "critics" is waiting to be scored; the report leaves it out.
    const scored = [['jury', r.jury], ...(passes && passes.length ? passes.map((c, n) => [`critics[${n}]`, c]) : r.critic === undefined ? [] : [['critic', r.critic]])];
    if (r.source !== undefined) { try { if (new URL(r.source).protocol !== 'https:') throw 0; } catch { errs.push(`${at}: source must be an https url`); } }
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
  const wrong = [];
  const scored = data.runs.filter((r) => criticOf(r) && mine(r)).map((r) => ({ ...r, critic: criticOf(r) }));
  let pairs = 0; let ordered = 0;
  for (const lo of scored) for (const hi of scored) {
    if (rank[lo.award] >= rank[hi.award]) continue;
    pairs++;
    if (lo.critic.overall < hi.critic.overall) ordered++;
    if (lo.critic.overall > hi.critic.overall) {
      wrong.push([lo.critic.overall - hi.critic.overall, `${lo.site} (${name(lo.award)}) scored ${lo.critic.overall} from the critic, above ${hi.site} (${name(hi.award)}) at ${hi.critic.overall}`]);
    }
  }
  // The widest inversions first: with a pool of dozens of sites there are hundreds, and the card lists ten.
  const warnings = wrong.sort((a, b) => b[0] - a[0]).map((w) => w[1]);
  const spread = offsets.overall ? round(offsets.overall.max - offsets.overall.min) : null;

  // How well each method predicts a site it hasn't seen.
  const full = used.filter((r) => hasCats(r.jury) && hasCats(r.critic));
  const error = { offset: leaveOneOut(used, fitOffset), mean: leaveOneOut(used, fitMean), line: full.length >= MIN_FOR_LINE && full.length === used.length ? leaveOneOut(full, fitLine) : null };
  // The line is fitted on winners only, so on a weaker site it reads outside what it has seen: a fit
  // with flat slopes would answer about the mean jury score for any site. It replaces the flat offset
  // only when it also beats that yardstick.
  const method = error.line !== null && error.line < error.offset && error.line < error.mean ? 'line' : 'offset';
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
        : 'Until a method beats that last number, the estimate says little about where a winner falls among winners, and it stays on the flat offset.') +
      (e.line === null ? ` A line per category is fitted from ${MIN_FOR_LINE} scored sites.` : ''));
  }
  if (result.swing) lines.push('', `**Swing between blind passes on the same evidence:** ${fmt(result.swing.mean)} on average, ${fmt(result.swing.max)} at most, over ${result.swing.sites} site${result.swing.sites === 1 ? '' : 's'}.`);
  if (result.age) lines.push('', `**Age of the capture:** gap ${fmt(result.age.fresh.gap)} on ${result.age.fresh.n} site${result.age.fresh.n === 1 ? '' : 's'} scored within ${FRESH_DAYS} days of the award, ${fmt(result.age.old.gap)} on ${result.age.old.n} scored later.`);
  if (result.ranking) lines.push('', `**Ranking:** ${result.ranking.ordered} of ${result.ranking.pairs} pairs of sites with different awards are in the right order (${Math.round(result.ranking.share * 100)}%).`);
  if (result.models.length) lines.push('', `Scored by: ${result.models.join(', ')}.`);
  if (result.warnings.length) {
    const shown = result.warnings.slice(0, 10);
    lines.push('', `Ranking warnings (the critic ordered these against their awards${result.warnings.length > shown.length ? `; the ${shown.length} widest of ${result.warnings.length}, \`report --json\` lists all` : ''}):`);
    for (const w of shown) lines.push(`- ${w}`);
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
  return sha(['shoot.mjs', 'crawl.mjs', 'loader.mjs', 'gate.mjs', 'browser.mjs', 'audit.mjs'].map((f) => { try { return fs.readFileSync(path.join(dir, f)); } catch { return ''; } }));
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
export async function runBatch({ runs, out, sites = 2, resume = false, redo = false, quick = false, dryRun = false, limitMs = 20 * 60000, exec = run, log = console.log, scripts = here }) {
  const manifestPath = path.join(out, 'manifest.json');
  let manifest = { sites: {} };
  if (!dryRun) fs.mkdirSync(out, { recursive: true });
  // A dry run reads the manifest too, so it lists what a real run would do.
  try { const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); if (m && typeof m.sites === 'object' && m.sites) manifest = { sites: m.sites }; } catch {}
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
    const same = resume && was && was.scripts === hash;
    if (same && (was.state === 'shot' || (was.state === 'unscorable' && !redo))) { log(`${r.site}: already ${was.state === 'shot' ? 'shot' : 'tried (not scorable)'} with these scripts, skipped`); continue; }
    // A run that was stopped part way leaves its sites at "shooting". One whose desktop step and audit
    // finished only needs its phone; the rest start over.
    const phoneOnly = Boolean(same && was.state === 'shooting' && Number.isFinite(was.desktopSeconds) && fs.existsSync(path.join(out, host, 'shots', 'summary.json')));
    if (phoneOnly) log(`${r.site}: desktop already shot with these scripts, only the phone is left`);
    todo.push({ host, site: r.site, url: r.url, dir: path.join(out, host), phoneOnly });
  }
  const shootArgs = (t, phase) => [path.join(scripts, 'shoot.mjs'), t.url, quick ? '--quick' : '--crawl', '--nav', '--out', path.join(t.dir, 'shots'), '--phase', phase];
  if (dryRun) {
    for (const t of todo) log(`${t.site}: ${t.url} → ${t.dir}\n${t.phoneOnly ? '' : `  node ${shootArgs(t, 'desktop').join(' ')}\n  node ${path.join(scripts, 'audit.mjs')} ${t.url} > ${path.join(t.dir, 'audit.txt')}\n`}  node ${shootArgs(t, 'phone').join(' ')}`);
    return manifest;
  }

  const entry = (t) => manifest.sites[t.host];
  const tries = new Map();
  const fail = (t, why) => { Object.assign(entry(t), { state: 'failed', error: why }); log(`  ${t.site}: failed, ${why}`); save(); };
  // Desktop, hover, keyboard and motion passes plus the audit: a few sites at a time.
  const desktop = async (t) => {
    if (t.phoneOnly) { t.phoneOnly = false; tries.set(t.host, 1); return true; }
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


// The rubric a critic may read, and the brief it is given, both cut from quality-bar.md so the
// runner and the skill can't drift apart.
export function criticBrief(qualityBar, { pack = false } = {}) {
  const from = qualityBar.indexOf('## Score rubric'); const to = qualityBar.indexOf('## Critic brief');
  if (from < 0 || to < from) throw new Error('quality-bar.md has no "Score rubric" section before "Critic brief"');
  const rubric = qualityBar.slice(from, to).trim() + '\n';
  const block = /```\n(You are an Awwwards juror[\s\S]*?)\n```/.exec(qualityBar.slice(to));
  if (!block) throw new Error('quality-bar.md has no critic brief block');
  const lines = block[1].split('\n');
  const at = (label) => lines.findIndex((l) => l.startsWith(label));
  const [r, sh, au] = [at('Rubric:'), at('Screenshots:'), at('Audit:')];
  if (r < 0 || sh < r || au < sh) throw new Error('the critic brief has no Rubric, Screenshots and Audit lines');
  const paths = pack
    ? ['Pack:        pack/ in this folder. Start with pack/index.md: it lists every sheet and the frames on it.',
      '             Each tile is labeled with its file name (d- desktop 1440, m- phone 390, s- phone 360,',
      '             l- phone in landscape, r- reduced motion, k- keyboard focus, h-NN-rest / h-NN-hover one',
      '             pointer target at rest and under the pointer). The home hero and the motion strips',
      '             (d-80-motion-intro, d-81-motion-scroll, d-90-transition: timed frames) are full size.',
      '             Each page has its report.json; pack/audit.txt is the audit and pack/dev.md lists what was measured.',
      'Originals:   shots/ in this folder. A sheet shows frames at about half size. When a score turns on a',
      '             detail you can\'t read (small type, a focus ring, a hover change), open that frame there.']
    : [...lines.slice(sh, au).map((l, i) => (i ? l : 'Screenshots: shots/ in this folder. Each page has its own folder with a report.json;')), 'Audit:       audit.txt in this folder'];
  let brief = [...lines.slice(0, r), 'Rubric:      rubric.md in this folder', ...paths, ...lines.slice(au + 1)].join('\n');
  if (pack) brief = brief.replace('1. Open every screenshot.', '1. Open every sheet and every full-size frame in the pack.');
  return { rubric, brief, hash: sha([rubric, brief]) };
}

// The critic's last JSON line, checked: every criterion a score, the overall recomputed from them.
export function parseCritic(text) {
  const lines = String(text || '').split('\n').map((l) => l.trim().replace(/^`+|`+$/g, '')).filter((l) => l.startsWith('{') && l.includes('"overall"'));
  for (const line of lines.reverse()) {
    let c; try { c = JSON.parse(line); } catch { continue; }
    if (!c || typeof c !== 'object' || !Object.keys(WEIGHTS).every((k) => isScore(c[k]))) continue;
    const out = { overall: round(weighted(c)) };
    for (const k of Object.keys(WEIGHTS)) out[k] = c[k];
    if (c.coverage && Number.isInteger(c.coverage.frames) && Number.isInteger(c.coverage.carry)) out.coverage = { frames: c.coverage.frames, carry: c.coverage.carry, ...(Number.isInteger(c.coverage.lead) ? { lead: c.coverage.lead } : {}) };
    const dev = {};
    for (const d of DEV) if (isScore(c.dev?.[d])) dev[d] = c.dev[d];
    if (Object.keys(dev).length) out.dev = dev;
    return out;
  }
  return null;
}

function runClaude(args, { cwd, limitMs }) {
  return new Promise((done) => {
    const child = spawn('claude', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = ''; let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-2000); });
    const timer = setTimeout(() => { stderr += '\nstopped: over the time limit'; child.kill('SIGKILL'); }, limitMs);
    child.on('error', (e) => { clearTimeout(timer); done({ status: null, stdout, stderr: e.code === 'ENOENT' ? 'the `claude` CLI was not found: install Claude Code or run the critics from the skill' : e.message }); });
    child.on('close', (status) => { clearTimeout(timer); done({ status, stdout, stderr }); });
  });
}

// Which login the `claude` CLI would use, from `claude auth status` (no model call). Only what tells
// one account from another without naming it: the plan, how it signed in, and the profile folder.
// The email and the organization in that output are never read into the result.
export function readAuthStatus(text) {
  let j; try { j = JSON.parse(String(text || '')); } catch { return null; }
  if (!j || typeof j !== 'object') return null;
  const word = (v) => (typeof v === 'string' && /^[\w .:/~-]{1,200}$/.test(v) ? v : null);
  return { loggedIn: j.loggedIn === true, plan: word(j.subscriptionType), method: word(j.authMethod), profile: word(j.configDirectory) };
}
function whoAmI() {
  const r = spawnSync('claude', ['auth', 'status'], { encoding: 'utf8', timeout: 30000 });
  return r.error || typeof r.stdout !== 'string' ? null : readAuthStatus(r.stdout);
}
// A refusal that every later pass would get too: stop instead of asking again.
const ACCOUNT_STOP = /spend limit|usage limit|credit balance|not signed in|isn.t signed in|authentication|invalid api key|please run \/login/i;

// One fresh, blind critic per site and pass. `ask(args, { cwd, limitMs })` runs Claude Code headless and
// resolves to { status, stdout, stderr }; tests pass their own. Returns one entry per site and pass.
// The passes are billed to whichever login the CLI holds, so `account` must name that login's plan
// (as `claude auth status` gives it) before anything is asked.
export async function runCritics({ out, passes = 3, parallel = 4, pack = false, only, model, account, dryRun = false, limitMs = 45 * 60000, ask = runClaude, who = whoAmI, exec = run, log = console.log, scripts = here,
  qualityBar = fs.readFileSync(path.join(scripts, '../references/quality-bar.md'), 'utf8') }) {
  let manifest;
  try { manifest = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8')); } catch { throw new Error(`no manifest.json in ${out}: run calibrate.mjs shoot first`); }
  const { rubric, brief, hash: briefHash } = criticBrief(qualityBar, { pack });
  const hosts = Object.entries(manifest.sites || {}).filter(([h, s]) => s && s.state === 'shot' && h === path.basename(h) && (!only || h === only.replace(/^www\./, ''))).map(([h]) => h);
  if (!hosts.length) throw new Error(only ? `${only} is not marked shot in the manifest` : 'no site in the manifest is marked shot');
  const args = ['-p', brief, '--output-format', 'json', '--tools', 'Read', 'Glob', ...(model ? ['--model', model] : [])];
  const login = who();
  const profileHint = 'To use another login and leave this one alone, sign in to a separate profile (CLAUDE_CONFIG_DIR=<folder> claude, then /login) and run this command with the same variable.';
  if (!login) log('Could not read `claude auth status`, so the login these passes would be billed to is unknown.');
  else log(`Login: ${login.loggedIn ? `plan "${login.plan || 'unknown'}", signed in through ${login.method || 'an unknown method'}` : 'not signed in'}${login.profile ? `, profile ${login.profile}` : ''}.`);
  if (!dryRun) {
    if (login && !login.loggedIn) throw new Error(`the \`claude\` CLI is not signed in. ${profileHint}`);
    const plan = login?.plan || 'unknown';
    if (!account) throw new Error(`name the login to bill with --account <plan>: every pass is charged to the login the \`claude\` CLI holds, which is "${plan}" here. Check that this is the account you mean, then add --account ${plan}. ${profileHint}`);
    if (String(account).toLowerCase() !== plan.toLowerCase()) throw new Error(`--account ${account} does not match the login the \`claude\` CLI holds ("${plan}"), so nothing was run. ${profileHint}`);
  }
  if (dryRun) {
    for (const h of hosts) log(`${h}: ${passes} pass${passes === 1 ? '' : 'es'} in ${path.join(out, h)}${pack ? ' (from a pack)' : ''}\n  claude -p <brief> ${args.slice(2).join(' ')}`);
    return [];
  }
  const jobs = [];
  for (const host of hosts) {
    const dir = path.join(out, host);
    fs.writeFileSync(path.join(dir, 'rubric.md'), rubric);
    const evidence = evidenceHashOf(dir);
    if (pack) {
      const made = await exec([path.join(scripts, 'pack.mjs'), path.join(dir, 'shots'), '--out', path.join(dir, 'pack'), '--audit', path.join(dir, 'audit.txt')], { limitMs: 10 * 60000 });
      if (made.status !== 0) { log(`${host}: pack.mjs failed, ${lastLine(made.stderr)}`); for (let n = 1; n <= passes; n++) jobs.push({ host, pass: n, failed: `pack.mjs: ${lastLine(made.stderr)}` }); continue; }
    }
    fs.mkdirSync(path.join(dir, 'critics'), { recursive: true });
    for (let n = 1; n <= passes; n++) jobs.push({ host, pass: n, dir, evidence });
  }
  const results = [];
  let stopped = null;
  const one = async (j) => {
    if (j.failed) { results.push({ host: j.host, pass: j.pass, error: j.failed }); return; }
    const file = path.join(j.dir, 'critics', `pass-${j.pass}.json`);
    try {
      const kept = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (kept.scores && kept.evidence === j.evidence && kept.brief === briefHash && kept.pack === pack && (!model || kept.model === model)) { results.push({ ...kept, reused: true }); return; }
    } catch {}
    if (stopped) { results.push({ host: j.host, pass: j.pass, error: `not asked: ${stopped}` }); return; }
    const t0 = Date.now();
    const res = await ask(args, { cwd: j.dir, limitMs });
    const seconds = Math.round((Date.now() - t0) / 1000);
    let reply = null; try { reply = JSON.parse(res.stdout); } catch {}
    const text = typeof reply?.result === 'string' ? reply.result : res.stdout;
    const scores = res.status === 0 ? parseCritic(text) : null;
    const used = reply?.modelUsage && typeof reply.modelUsage === 'object' ? Object.keys(reply.modelUsage) : [];
    const u = reply?.usage || {};
    const entry = { host: j.host, pass: j.pass, scores, model: model || used.sort((a, b) => (reply.modelUsage[b]?.outputTokens || 0) - (reply.modelUsage[a]?.outputTokens || 0))[0] || null,
      seconds, tokens: { input: (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0), output: u.output_tokens || 0 },
      evidence: j.evidence, brief: briefHash, pack, scored: new Date().toISOString().slice(0, 10), account: login?.plan || 'unknown' };
    if (!scores) entry.error = res.status === 0 ? 'the reply had no score line with all four criteria' : lastLine(res.stderr) || lastLine(typeof reply?.result === 'string' ? reply.result : '') || `exit ${res.status}`;
    fs.writeFileSync(path.join(j.dir, 'critics', `pass-${j.pass}.md`), text || '');
    fs.writeFileSync(file, JSON.stringify(entry, null, 2) + '\n');
    log(`${j.host} pass ${j.pass}: ${scores ? `overall ${scores.overall}` : `failed, ${entry.error}`} in ${seconds} s`);
    if (!scores && !stopped && ACCOUNT_STOP.test(entry.error)) { stopped = entry.error; log(`Stopping: the account refused a pass (${entry.error}). No more passes will be asked.`); }
    results.push(entry);
  };
  const queue = [...jobs];
  await Promise.all(Array.from({ length: Math.min(parallel, queue.length) }, async () => { for (let j; (j = queue.shift());) await one(j); }));
  return results.sort((a, b) => (a.host < b.host ? -1 : a.host > b.host ? 1 : a.pass - b.pass));
}
// The shots and audit only: packs and critic passes sit beside them and must not change the hash.
function evidenceHashOf(dir) {
  const parts = [evidenceHash(path.join(dir, 'shots')) || ''];
  try { parts.push(fs.readFileSync(path.join(dir, 'audit.txt'))); } catch {}
  return sha(parts);
}

// Writes each site's passes into its run as "critics". Returns how many runs changed.
export function applyCritics(data, results) {
  let n = 0;
  for (const r of data.runs) {
    const mine = results.filter((x) => x.scores && x.host === hostOf(r.url));
    if (!mine.length) continue;
    r.critics = mine.map((x) => ({ ...x.scores, ...(x.model ? { model: x.model } : {}) }));
    delete r.critic;
    r.scored = mine[0].scored; r.scripts = 'showpiece'; r.rubric = mine[0].brief;
    const models = [...new Set(mine.map((x) => x.model).filter(Boolean))];
    if (models.length === 1) r.model = models[0]; else delete r.model;
    n++;
  }
  return n;
}


// What an awwwards.com site page says: read from its HTML as text, never run or followed.
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const JURY_LABELS = [['design', /^design$/i], ['usability', /^usability$/i], ['creativity', /^creativity$/i], ['content', /^content$/i],
  ['semantics', /^semantics/i], ['animations', /^animations/i], ['accessibility', /^accessibility$/i], ['wpo', /^wpo$/i], ['responsive', /^responsive/i], ['markup', /^markup/i]];
const unescape = (t) => String(t).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
export function parseAward(html) {
  const h = String(html || '');
  const title = unescape((/<title>([^<]*)<\/title>/i.exec(h) || [])[1] || '');
  const m = /^(.*?)\s+-\s+Awwwards\s+(.*)$/.exec(title);
  if (!m) throw new Error('not an awwwards.com site page (no "<name> - Awwwards <award>" title)');
  const kind = m[2].toLowerCase();
  const award = /sotm|site of the month/.test(kind) ? 'sotm' : /sotd|site of the day/.test(kind) ? 'sotd' : /honorable/.test(kind) ? 'hm' : /nominee/.test(kind) ? 'none' : null;
  if (!award) throw new Error(`an award this script doesn't know: "${m[2]}"`);
  const d = /<h2[^>]*>\s*(?:Site of the Day|Site of the Month|Honorable Mention|Nominee)[^<]*?-\s*([A-Z][a-z]{2})[a-z]*\.? (\d{1,2}),? (20\d\d)\s*<\/h2>/.exec(h);
  const date = d && MONTHS[d[1].toLowerCase()] ? `${d[3]}-${String(MONTHS[d[1].toLowerCase()]).padStart(2, '0')}-${d[2].padStart(2, '0')}` : null;
  const visit = /<a\b[^>]*\bhref="(https?:\/\/[^"]+)"[^>]*data-controller="visit-count"/.exec(h) || /<a\b[^>]*data-controller="visit-count"[^>]*\bhref="(https?:\/\/[^"]+)"/.exec(h);
  let url = null;
  try { const u = new URL(unescape(visit[1])); if (/^https?:$/.test(u.protocol) && !/(^|\.)awwwards\.com$/.test(u.hostname)) { u.search = ''; u.hash = ''; url = u.href; } } catch {}
  // The score bars: ten labels and ten notes, in the same order.
  const labels = [...h.matchAll(/layout-overall__type">([^<]+)</g)].map((x) => unescape(x[1]));
  const notes = [...h.matchAll(/data-note="([\d.]+)"/g)].map((x) => Number(x[1]));
  const overall = Number((/c-heading-score__note">[^\d<]*([\d.]+)/.exec(h) || [])[1]);
  let jury = null;
  if (labels.length === 10 && notes.length === 10 && notes.every((n) => isScore(n) && n > 0) && isScore(overall) && overall > 0) {
    const by = {};
    labels.forEach((l, i) => { const k = JURY_LABELS.find(([, re]) => re.test(l))?.[0]; if (k) by[k] = notes[i]; });
    if (JURY_LABELS.every(([k]) => k in by)) {
      jury = { overall, design: by.design, usability: by.usability, creativity: by.creativity, content: by.content, dev: Object.fromEntries(DEV.map((k) => [k, by[k]])) };
    }
  }
  return { site: m[1], award, date, url, jury };
}

// Adds the page's site to the runs, or updates the run for the same host. Returns the run.
export function addRun(data, page, { source, award } = {}) {
  const a = award || page.award;
  if (!AWARDS.includes(a)) throw new Error(`award must be one of ${AWARDS.join(', ')}`);
  if (!page.url) throw new Error('the page has no "Visit Site" link to a live site');
  if ((a === 'sotd' || a === 'sotm') && !page.jury) throw new Error('the page shows no jury scores, which a Site of the Day or Month has');
  const host = hostOf(page.url);
  let r = data.runs.find((x) => { try { return hostOf(x.url) === host; } catch { return false; } });
  if (!r) { r = { scripts: 'showpiece' }; data.runs.push(r); }
  Object.assign(r, { site: page.site, url: page.url, award: a, ...(page.date ? { date: page.date } : {}), jury: page.jury && a !== 'hm' && a !== 'none' ? page.jury : null, ...(source ? { source } : {}) });
  return r;
}

function cli() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  const flag = (f) => args.includes(f);
  const value = (f, d) => { const i = args.indexOf(f); return i > -1 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };
  const valued = ['--write', '--only', '--out', '--sites', '--limit', '--passes', '--parallel', '--model', '--award', '--account'];
  const positional = args.slice(1).filter((a, i, all) => !a.startsWith('--') && !valued.includes(all[i - 1]));
  const target = cmd === 'add' ? positional.shift() : null;
  const runsPath = path.resolve(positional[0] || path.join(here, '../references/calibration-runs.json'));

  if (!['report', 'shoot', 'critic', 'add'].includes(cmd) || (cmd === 'add' && !target)) {
    console.error('usage: node calibrate.mjs report [runs.json] [--write [calibration.md]] [--include-original] [--json]\n' +
      '       node calibrate.mjs shoot [runs.json] [--only <host>] [--out dir] [--sites n] [--resume] [--redo] [--limit min] [--quick] [--dry-run]\n' +
      '       node calibrate.mjs add <awwwards site page url | saved page.html> [runs.json] [--award sotm]\n' +
      '       node calibrate.mjs critic [runs.json] [--only <host>] [--out dir] [--passes n] [--parallel n] [--pack] [--model id] --account <plan> [--apply] [--dry-run]');
    process.exit(1);
  }
  let data;
  try { data = JSON.parse(fs.readFileSync(runsPath, 'utf8')); } catch (e) { console.error(`Can't read ${runsPath}: ${e.message}`); process.exit(1); }
  const errs = validate(data);
  if (errs.length) { console.error(`${runsPath}:\n  ${errs.join('\n  ')}`); process.exit(1); }

  if (cmd === 'add') {
    (async () => {
      let html; let source;
      if (/^https?:\/\//.test(target)) {
        const u = new URL(target);
        if (u.protocol !== 'https:' || !/(^|\.)awwwards\.com$/.test(u.hostname) || !u.pathname.startsWith('/sites/')) throw new Error('give an https://www.awwwards.com/sites/... page');
        const res = await fetch(u, { headers: { 'user-agent': 'showpiece-calibrate (one page per call)' }, redirect: 'error' });
        if (!res.ok) throw new Error(`${u.href} answered ${res.status}`);
        html = await res.text(); source = u.origin + u.pathname;
      } else html = fs.readFileSync(path.resolve(target), 'utf8');
      const r = addRun(data, parseAward(html), { source, award: value('--award') });
      const after = validate(data);
      if (after.length) throw new Error(after.join('; '));
      fs.writeFileSync(runsPath, JSON.stringify(data, null, 2) + '\n');
      console.log(`${r.site}: ${name(r.award)}${r.date ? `, ${r.date}` : ''}, ${r.url}${r.jury ? `, jury ${r.jury.overall}` : ', no jury scores'}. Written to ${runsPath}.`);
    })().catch((e) => { console.error(e.message); process.exit(1); });
    return;
  }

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

  if (cmd === 'critic') {
    const out = path.resolve(value('--out', '.jury/calibration'));
    const passes = Math.max(1, Math.min(5, parseInt(value('--passes', '3'), 10) || 3));
    const parallel = Math.max(1, Math.min(8, parseInt(value('--parallel', '4'), 10) || 4));
    runCritics({ out, passes, parallel, pack: flag('--pack'), only: value('--only'), model: value('--model'), account: value('--account'), dryRun: flag('--dry-run'), limitMs: 45 * 60000 }).then((res) => {
      if (flag('--dry-run')) return;
      const ok = res.filter((r) => r.scores); const bad = res.filter((r) => !r.scores);
      const secs = ok.filter((r) => !r.reused).map((r) => r.seconds);
      console.log(`\n${ok.length} critic passes kept${secs.length ? `, ${Math.round(secs.reduce((a, b) => a + b, 0) / secs.length)} s each on average` : ''}${bad.length ? `; ${bad.length} failed: ${bad.map((b) => `${b.host} pass ${b.pass}`).join(', ')}` : ''}.`);
      if (flag('--apply')) {
        const n = applyCritics(data, res);
        fs.writeFileSync(runsPath, JSON.stringify(data, null, 2) + '\n');
        console.log(`Wrote the passes of ${n} site${n === 1 ? '' : 's'} into ${runsPath}. Next: calibrate.mjs report --write.`);
      }
    }).catch((e) => { console.error(e.message); process.exit(1); });
    return;
  }

  // shoot
  const only = value('--only');
  const out = path.resolve(value('--out', '.jury/calibration'));
  const runs = data.runs.filter((r) => !only || hostOf(r.url) === only.replace(/^www\./, ''));
  if (!runs.length) { console.error(only ? `No run for ${only}.` : 'No runs.'); process.exit(1); }
  const sites = Math.max(1, Math.min(4, parseInt(value('--sites', '2'), 10) || 1));
  const limit = Math.max(1, parseInt(value('--limit', '20'), 10) || 20);
  runBatch({ runs, out, sites, resume: flag('--resume'), redo: flag('--redo'), quick: flag('--quick'), dryRun: flag('--dry-run'), limitMs: limit * 60000 }).then((m) => {
    if (flag('--dry-run')) return;
    const all = Object.values(m.sites);
    const n = (st) => all.filter((x) => x.state === st).length;
    console.log(`\n${n('shot')} shot, ${n('unscorable')} not scorable, ${n('failed')} failed. The manifest is ${path.join(out, 'manifest.json')}.`);
    console.log('Next: one fresh, blind critic per site marked shot (references/quality-bar.md, "Critic brief"), then add its scores to the runs file and run `calibrate.mjs report --write`.');
  }).catch((e) => { console.error(e.message); process.exit(1); });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) cli();
