// The arithmetic of calibration: what a runs file must hold, one run's critic score, and how critic scores
// compare with jury scores. No files, no processes: calibrate.mjs and score.mjs read the data and pass it in.

export const CATS = ['overall', 'design', 'usability', 'creativity', 'content'];
export const DEV = ['semantics', 'animations', 'accessibility', 'wpo', 'responsive', 'markup'];
const LABEL = { overall: 'Overall', design: 'Design', usability: 'Usability', creativity: 'Creativity', content: 'Content',
  semantics: 'Sem/SEO', animations: 'Anim', accessibility: 'A11y', wpo: 'WPO', responsive: 'Resp', markup: 'Markup' };
export const AWARDS = ['sotm', 'sotd', 'hm', 'none'];
export const WEIGHTS = { design: 0.4, usability: 0.3, creativity: 0.2, content: 0.1 };
// Fewer scored sites than this and a fitted line is noise: the flat offset stays.
export const MIN_FOR_LINE = 8;
// A site scored within this many days of its award is still likely the one the jury saw.
export const FRESH_DAYS = 35;
// With this many fresh winners the offset is measured on them alone; with fewer, on every winner.
export const MIN_FRESH = 8;

export const isScore = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 10;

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
export const round = (n) => Math.round(n * 100) / 100;

const median = (xs) => { const a = [...xs].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
export const weighted = (s) => Object.entries(WEIGHTS).reduce((a, [c, w]) => a + w * s[c], 0);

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

  // The winners the estimate is fitted on: an old site has often changed since its jury saw it.
  const recent = used.filter((r) => { const d = days(r); return d !== null && d <= FRESH_DAYS; });
  const basis = recent.length >= MIN_FRESH ? 'fresh' : 'all';
  const base = basis === 'fresh' ? recent : used;

  // How well each method predicts a site it hasn't seen.
  const full = base.filter((r) => hasCats(r.jury) && hasCats(r.critic));
  const error = { offset: leaveOneOut(base, fitOffset), mean: leaveOneOut(base, fitMean), line: full.length >= MIN_FOR_LINE && full.length === base.length ? leaveOneOut(full, fitLine) : null };
  // The line is fitted on winners only, so on a weaker site it reads outside what it has seen: a fit
  // with flat slopes would answer about the mean jury score for any site. It replaces the flat offset
  // only when it also beats that yardstick.
  const method = error.line !== null && error.line < error.offset && error.line < error.mean ? 'line' : 'offset';
  // An estimate worth showing beats the yardstick. Too few sites to tell: null.
  const useful = error.offset === null ? null : error[method] < error.mean;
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

  return { runs: used.length, offsets, dev, perSite, warnings, spread, estimateOffset: base.length ? round1(mean(base.map((r) => r.jury.overall - r.critic.overall))) : null,
    basis, fitted: base.length, useful, error, method, line, swing, age, models, ranking: pairs ? { pairs, ordered, share: round(ordered / pairs) } : null };
}

// The jury estimate for one critic score, by the method that did best on sites left out.
export function estimate(critic, data, opts) {
  const r = compute(data, opts);
  if (!critic || !isScore(critic.overall) || r.estimateOffset === null) return null;
  const byLine = r.method === 'line' && hasCats(critic);
  const value = byLine ? Object.entries(WEIGHTS).reduce((a, [c, w]) => a + w * (r.line[c].a + r.line[c].b * critic[c]), 0) : critic.overall + r.estimateOffset;
  return { estimate: round1(value), method: byLine ? 'line' : 'offset', offset: r.estimateOffset, error: byLine ? r.error.line : r.error.offset, baseline: r.error.mean, useful: r.useful, basis: r.basis, runs: r.fitted, spread: r.spread, models: r.models };
}
const round1 = (n) => Math.round(n * 10) / 10;
export const name = (a) => ({ sotm: 'Site of the Month', sotd: 'Site of the Day', hm: 'Honorable Mention', none: 'no award' }[a]);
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
  lines.push('', `**Jury estimate offset: +${result.estimateOffset.toFixed(1)}** (the mean overall gap${result.basis === 'fresh' ? ` on the ${result.fitted} winners scored within ${FRESH_DAYS} days of the award` : ''}, to one decimal).` +
    ` Overall spread across runs: ${fmt(result.spread)}.`);
  const e = result.error;
  if (e && e.offset !== null) {
    lines.push('', `**Error on a site left out of the fit** (mean, in points): flat offset ${fmt(e.offset)}` +
      `${e.line !== null ? `, a line per category ${fmt(e.line)}` : ''}, and ${fmt(e.mean)} for answering the mean jury score whatever the critic said. ` +
      (Math.min(e.offset, e.line ?? Infinity) < e.mean ? `The estimate uses ${result.method === 'line' ? 'the line per category' : 'the flat offset'}.`
        : 'Until a method beats that last number, the estimate says nothing a guess would not, and score cards leave it out.') +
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
