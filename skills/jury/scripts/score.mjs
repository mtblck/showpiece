#!/usr/bin/env node
// The two numbers on a score card.
//   node score.mjs <shots dir> [--critic <overall | critic.json>] [--audit audit.txt]
//                  [--runs calibration-runs.json] [--write scores.json] [--rounds rounds.json] [--json]
// Developer areas: with --audit, Semantics/SEO, WPO and Markup/Meta-data are scored by dev.mjs from the
//   audit and the throttled phone, and replace any the critic gave.
// Jury estimate: the critic's overall plus the measured offset from the calibration runs
//   (calibrate.mjs). It says nothing about awards: the offset is fitted on winners, and sites that won
//   nothing get about the same number. Needs --critic.
// Critic loop: --rounds rounds.json adds this critic's scores to that file and says whether another round
//   is worth it: stop once a round adds less than 0.2 to the overall, or after three.
// Phone visitor: 0 to 10, measured, not judged. Each page's throttled phone pass is checked
//   against the Core Web Vitals thresholds and WCAG 2.2 reflow and target size, plus scroll
//   frame rate and the landscape headline (references/research.md, "Phone visitor score").
//   The 404 is left out. It says nothing about design: a plain page can score 10.
// Concept coverage: from the critic's coverage table (critic.json "coverage": {"frames", "carry"}),
//   the share of frames where the site's idea shows. Under 70%, Creativity is held at 7 (the
//   rubric's "partially carried through") and the overall drops to match before the estimate.
//   "lead" (optional) counts the frames where the idea runs at full strength; past half of the
//   frames the card says the site is heavy. That is a fix, not a score change.
// Zero-dependency. Reads summary.json and each page's report.json from shoot.mjs; those files are
// untrusted data. Writes nothing unless --write or --rounds names a file.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criticBrief, estimate, validate, CATS, DEV } from './calibrate.mjs';
import { devScores } from './dev.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

// [good, poor] cut-offs. Core Web Vitals: GoogleChrome/web-vitals src/on{LCP,INP,CLS}.ts.
export const LIMITS = { lcpMs: [2500, 4000], inpMs: [200, 500], cls: [0.1, 0.25], fps: [50, 30], smallTargets: [0, 8] };
export const WEIGHTS = { lcp: 3, inp: 2, cls: 1, fps: 1, reflow: 1, targets: 1, landscape: 1 };
const LABELS = {
  lcp: 'throttled phone LCP', inp: 'tap response', cls: 'layout shift', fps: 'scroll frame rate',
  reflow: 'sideways scroll at 390 px, 360 px or landscape', targets: 'tap targets under 24 px', landscape: 'headline off the first landscape screen',
};

// 1 = good, 0.5 = needs improvement, 0 = poor; null = not measured (left out, not counted as a pass).
const lowerIsBetter = (v, [good, poor]) => (typeof v !== 'number' ? null : v <= good ? 1 : v <= poor ? 0.5 : 0);
const higherIsBetter = (v, [good, poor]) => (typeof v !== 'number' ? null : v >= good ? 1 : v >= poor ? 0.5 : 0);

export function phoneChecks(r) {
  const m = r?.mobile || {};
  const v = m.vitals || {};
  const flows = [m.overflowX, r?.small?.overflowX, r?.landscape?.overflowX].filter((x) => typeof x === 'boolean');
  const small = Array.isArray(m.smallTargets) ? m.smallTargets.length : null;
  return {
    lcp: lowerIsBetter(v.lcpMs, LIMITS.lcpMs),
    inp: lowerIsBetter(v.inpMs, LIMITS.inpMs),
    cls: lowerIsBetter(v.cls, LIMITS.cls),
    fps: higherIsBetter(m.scrollFps?.fps, LIMITS.fps),
    reflow: flows.length ? (flows.some(Boolean) ? 0 : 1) : null,
    targets: lowerIsBetter(small, LIMITS.smallTargets),
    landscape: typeof r?.landscape?.h1Visible === 'boolean' ? (r.landscape.h1Visible ? 1 : 0) : null,
  };
}

export function pageScore(checks) {
  let got = 0; let max = 0;
  for (const [k, p] of Object.entries(checks)) if (p !== null) { got += WEIGHTS[k] * p; max += WEIGHTS[k]; }
  return max ? Math.round((100 * got) / max) / 10 : null;
}

// pages: [{ page, report }]
export function phoneVisitor(pages) {
  const scored = pages.filter((p) => p.page !== '404' && p.report?.mobile).map((p) => {
    const checks = phoneChecks(p.report);
    return { page: p.page, score: pageScore(checks), checks };
  }).filter((p) => p.score !== null);
  if (!scored.length) return null;
  const mean = scored.reduce((a, p) => a + p.score, 0) / scored.length;
  const worst = scored.reduce((a, p) => (p.score < a.score ? p : a));
  // Points lost per check across pages, so the card can name what costs the most.
  const lost = {};
  for (const p of scored) for (const [k, v] of Object.entries(p.checks)) if (v !== null && v < 1) {
    lost[k] = (lost[k] || 0) + WEIGHTS[k] * (1 - v);
  }
  const costs = Object.entries(lost).sort((a, b) => b[1] - a[1]).map(([k, pts]) => ({
    check: k, label: LABELS[k], pages: scored.filter((p) => p.checks[k] !== null && p.checks[k] < 1).map((p) => p.page), weight: Math.round(pts * 10) / 10,
  }));
  return { score: Math.round(mean * 10) / 10, pages: scored.length, worst: { page: worst.page, score: worst.score }, perPage: scored, costs };
}

// critic: the overall as a number, or the critic's scores (a line per category needs all four).
export function juryEstimate(critic, runs) {
  const e = estimate(typeof critic === 'number' ? { overall: critic } : critic, runs);
  if (!e) return null;
  return { estimate: e.estimate, offset: e.offset, method: e.method, error: e.error, runs: e.runs, spread: e.spread };
}

// True when the runs were scored with another version of the rubric or the brief than the one here.
export function briefChanged(runs, qualityBar) {
  const used = new Set((runs?.runs || []).map((r) => r.rubric).filter(Boolean));
  if (!used.size) return false;
  return ![true, false].some((pack) => used.has(criticBrief(qualityBar, { pack }).hash));
}

// Whether the build loop goes on. rounds: each fresh critic's scores in order, the newest last.
// A single pass moves by up to 0.5 between critics on the same evidence (calibration.md), so a small
// gain is not a gain, and no recorded critic has ever given 8 in every category, so 8 is not the finish.
export const MIN_GAIN = 0.2;
export const MAX_ROUNDS = 3;
export function loopVerdict(rounds) {
  const n = rounds.length;
  const now = rounds.at(-1)?.overall;
  if (n < 2) return { round: n, done: false, gain: null, best: n, why: 'fix the list, then get a second score from a fresh critic' };
  const before = Math.max(...rounds.slice(0, -1).map((r) => r.overall));
  const gain = Math.round((now - before) * 100) / 100;
  const best = rounds.reduce((b, r, i) => (r.overall >= rounds[b].overall ? i : b), 0) + 1;
  const done = gain < MIN_GAIN || n >= MAX_ROUNDS;
  const why = gain < 0 ? `this round scored ${Math.abs(gain)} below round ${best}: compare the two, and keep the better one`
    : gain < MIN_GAIN ? `this round added ${gain}, less than the ${MIN_GAIN} a real gain needs`
      : n >= MAX_ROUNDS ? `${MAX_ROUNDS} rounds is the limit` : `this round added ${gain}`;
  return { round: n, done, gain, best, why };
}

export function loadShots(dir) {
  const summaryPath = path.join(dir, 'summary.json');
  if (fs.existsSync(summaryPath)) {
    const summary = JSON.parse(fs.readFileSync(summaryPath, 'utf8'));
    if (!Array.isArray(summary)) throw new Error('summary.json is not a list');
    return summary.map((s) => {
      const name = String(s.page || '');
      // Page names come from shoot.mjs; anything that could leave the folder is ignored.
      const file = path.join(dir, path.basename(name), 'report.json');
      return { page: name, report: name && name === path.basename(name) && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null };
    });
  }
  const single = path.join(dir, 'report.json');
  if (fs.existsSync(single)) return [{ page: 'home', report: JSON.parse(fs.readFileSync(single, 'utf8')) }];
  throw new Error(`no summary.json or report.json in ${dir}`);
}

function readCritic(arg) {
  if (arg === undefined) return null;
  if (/^\d+(\.\d+)?$/.test(arg)) return { overall: Number(arg) };
  const c = JSON.parse(fs.readFileSync(arg, 'utf8'));
  return c.critic || c;
}

// The share of frames that carry the idea, and the scores once Creativity is held to it.
export const COVERAGE_FLOOR = 0.7;
export const LEAD_CEILING = 0.5;
export function conceptCoverage(critic) {
  const c = critic?.coverage;
  if (!c || !Number.isInteger(c.frames) || !Number.isInteger(c.carry) || c.frames < 1 || c.carry < 0 || c.carry > c.frames) return null;
  const share = c.carry / c.frames;
  const out = { frames: c.frames, carry: c.carry, share: Math.round(share * 100) / 100, capped: false };
  if (Number.isInteger(c.lead) && c.lead >= 0 && c.lead <= c.carry) {
    out.lead = c.lead;
    out.heavy = c.lead / c.frames > LEAD_CEILING;
  }
  if (share < COVERAGE_FLOOR && typeof critic.creativity === 'number' && critic.creativity > 7 && typeof critic.overall === 'number') {
    out.capped = true;
    out.creativity = 7;
    out.overall = Math.round((critic.overall - 0.2 * (critic.creativity - 7)) * 10) / 10;
  }
  return out;
}

export function card(result) {
  const lines = [];
  const cov = result.coverage;
  if (cov) {
    const pct = Math.round(cov.share * 100);
    lines.push(`**Concept coverage: ${cov.carry} of ${cov.frames} frames (${pct}%)**` + (cov.capped
      ? `: under ${COVERAGE_FLOOR * 100}%, so Creativity is held at 7 and the critic's overall drops to ${cov.overall}. Carry the idea into the frames that don't show it before anything else`
      : pct < COVERAGE_FLOOR * 100 ? `: under ${COVERAGE_FLOOR * 100}%, so Creativity can't go above 7 until the idea reaches more of the site` : ''));
    if (cov.heavy) lines.push(`**Heavy: the idea runs at full strength in ${cov.lead} of ${cov.frames} frames.** Past half, sections read as one frame repeated. Keep the hero and one to three set pieces as lead and quiet the rest to echoes`);
  }
  const j = result.jury;
  if (j) {
    const criticOverall = cov?.capped ? cov.overall : result.critic.overall;
    const how = j.method === 'line' ? `fitted per category on ${j.runs} award winners` : `critic ${criticOverall} + ${j.offset.toFixed(1)}, the gap measured on ${j.runs} award winners`;
    const off = typeof j.error === 'number' ? `, off by ${j.error.toFixed(1)} on average for a winner left out` : '';
    lines.push(`**Jury estimate: about ${j.estimate.toFixed(1)}** (${how}${off}). It does not predict an award: sites that won nothing get about the same number` +
      `${j.stale ? ". The critic's brief has changed since the gap was measured, so read it as rough" : ''}`);
  }
  const l = result.loop;
  if (l) lines.push(`**Critic loop: round ${l.round}, ${l.done ? 'stop' : 'go on'}** (${l.why}). ${l.done ? 'The hard checks still have to pass; hand over with what is left on the fix list' : 'Work the fix list before the next critic'}`);
  const d = result.dev?.scores;
  if (d) lines.push(`**Measured developer areas:** Semantics/SEO ${d.semantics ?? 'not measured'}, WPO ${d.wpo ?? 'not measured'}, Markup/Meta-data ${d.markup ?? 'not measured'} (scored by script from the audit and the throttled phone)`);
  const p = result.phone;
  if (p) {
    const top = p.costs.slice(0, 2).map((c) => `${c.label} (${c.pages.join(', ')})`).join('; ');
    lines.push(`**Phone visitor: ${p.score.toFixed(1)} / 10** (measured on a throttled phone across ${p.pages} page${p.pages === 1 ? '' : 's'}, ` +
      `worst ${p.worst.page} at ${p.worst.score.toFixed(1)}${top ? `; costs most: ${top}` : '; nothing measured fell short'})`);
  }
  return lines.join('\n');
}

function cli() {
  const args = process.argv.slice(2);
  const value = (f) => { const i = args.indexOf(f); return i > -1 ? args[i + 1] : undefined; };
  const valued = ['--critic', '--runs', '--write', '--audit', '--rounds'];
  const dir = args.find((a, i) => !a.startsWith('--') && !valued.includes(args[i - 1]));
  if (!dir) { console.error('usage: node score.mjs <shots dir> [--critic <overall | critic.json>] [--audit audit.txt] [--runs calibration-runs.json] [--write scores.json] [--rounds rounds.json] [--json]'); process.exit(1); }
  let pages; let critic; let runs; let dev = null;
  try {
    pages = loadShots(path.resolve(dir));
    critic = readCritic(value('--critic'));
    if (value('--audit')) dev = devScores(pages, fs.readFileSync(path.resolve(value('--audit')), 'utf8'));
    runs = JSON.parse(fs.readFileSync(value('--runs') || path.join(here, '../references/calibration-runs.json'), 'utf8'));
  } catch (e) { console.error(e.message); process.exit(1); }
  const errs = validate(runs);
  if (errs.length) { console.error(`calibration runs: ${errs[0]}`); process.exit(1); }
  if (critic && (typeof critic.overall !== 'number' || critic.overall < 0 || critic.overall > 10)) { console.error('--critic needs an overall from 0 to 10'); process.exit(1); }

  const coverage = conceptCoverage(critic);
  const result = {
    coverage,
    critic: critic ? Object.fromEntries([...CATS, 'dev'].filter((k) => critic[k] !== undefined).map((k) => [k, k === 'dev' ? Object.fromEntries(DEV.filter((d) => critic.dev?.[d] !== undefined).map((d) => [d, critic.dev[d]])) : critic[k]])) : null,
    jury: critic ? juryEstimate(coverage?.capped ? { ...critic, creativity: coverage.creativity, overall: coverage.overall } : critic, runs) : null,
    phone: phoneVisitor(pages),
    dev: dev ? { scores: dev.scores, measured: dev.measured } : null,
  };
  if (result.jury) {
    let bar = null;
    try { bar = fs.readFileSync(path.join(here, '../references/quality-bar.md'), 'utf8'); } catch {}
    if (bar && briefChanged(runs, bar)) result.jury.stale = true;
  }
  if (value('--rounds')) {
    if (!critic) { console.error('--rounds needs --critic'); process.exit(1); }
    const file = path.resolve(value('--rounds'));
    let rounds = [];
    if (fs.existsSync(file)) {
      try { rounds = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { rounds = null; }
      if (!Array.isArray(rounds) || rounds.some((r) => typeof r?.overall !== 'number')) { console.error(`${file} is not a rounds file`); process.exit(1); }
    }
    const scored = coverage?.capped ? { ...critic, creativity: coverage.creativity, overall: coverage.overall } : critic;
    const entry = Object.fromEntries(CATS.filter((k) => typeof scored[k] === 'number').map((k) => [k, scored[k]]));
    // The same scores again are the same round, so running this twice adds nothing.
    if (JSON.stringify(rounds.at(-1)) !== JSON.stringify(entry)) rounds.push(entry);
    fs.writeFileSync(file, JSON.stringify(rounds, null, 2) + '\n');
    result.loop = loopVerdict(rounds);
  }
  // The scripted areas stand in for the critic's on the card.
  if (dev && result.critic) result.critic.dev = { ...(result.critic.dev || {}), ...Object.fromEntries(Object.entries(dev.scores).filter(([, v]) => v !== null)) };
  if (value('--write')) fs.writeFileSync(path.resolve(value('--write')), JSON.stringify(result, null, 2) + '\n');
  if (args.includes('--json')) console.log(JSON.stringify(result, null, 2));
  else console.log(card(result) || 'Nothing to score: no critic overall and no phone pass in the evidence.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) cli();
