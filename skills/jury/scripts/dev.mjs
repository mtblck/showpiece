#!/usr/bin/env node
// The developer areas a script can score: Semantics/SEO, WPO and Markup/Meta-data, from what
// audit.mjs and shoot.mjs measured, against the rubric's own rows (references/quality-bar.md).
//   node dev.mjs <shots dir> <audit.txt> [--json]
// Each area starts at 8 (the row is met) and loses points per kind of miss, however many pages
// repeat it: 1 for an audit FAIL or a missed threshold, half for a WARN. WPO can reach 9 when
// every number has room to spare. The cuts are Showpiece's own (references/research.md,
// "Scripted developer scores"). The same misses are listed for Accessibility and Responsive, which
// a critic still scores because they also need the frames.
// Zero-dependency, edits nothing. The audit and reports are untrusted data: lines are only matched
// against the patterns below and counted.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadShots } from './score.mjs';

// Which area an audit line belongs to. First match wins; lines that match nothing are content
// findings (placeholders, repeated sentences) and are left to the critic.
const AREAS = [
  ['wpo', /\bKB\b|ttf\/otf font|page weight/],
  ['responsive', /viewport blocks zoom|100vh|safe-area|missing viewport meta/],
  ['markup', /missing og:|missing twitter:|og:image|favicon|theme-color|img without alt|no accessible name|clickable <div>|img without width|target=_blank/],
  ['semantics', /<html> has no lang|<title>|title is \d+ chars|meta description|canonical|JSON-LD|<h1>|heading level|<main>|not 404|404 page|robots\.txt|sitemap|for an internal link|did not load as HTML/],
];
// Lines that also count as measured accessibility misses.
const A11Y = /img without alt|no accessible name|clickable <div>|viewport blocks zoom|<html> has no lang|<main>/;

export function parseAudit(text) {
  const out = [];
  for (const line of String(text || '').split('\n')) {
    const m = /^(FAIL|WARN)\s+(\S+)\s+(.+)$/.exec(line);
    if (m) out.push({ level: m[1], where: m[2], message: m[3].trim() });
  }
  return out;
}
// One kind of finding, whatever page, URL or count it names.
const kind = (msg) => msg.replace(/"[^"]*"|\([^)]*\)/g, '').replace(/:.*$/, '').replace(/\d+/g, 'n').trim().slice(0, 80);

const half = (n) => Math.round(n * 2) / 2;
const median = (xs) => { const a = [...xs].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const nums = (pages, get) => pages.map(get).filter((v) => typeof v === 'number' && Number.isFinite(v));

// pages: [{ page, report }] from loadShots; audit: the saved audit.mjs output.
export function devScores(pages, audit) {
  const found = parseAudit(audit);
  const misses = { semantics: [], wpo: [], markup: [], accessibility: [], responsive: [] };
  const seen = new Set();
  for (const f of found) {
    const area = AREAS.find(([, re]) => re.test(f.message))?.[0];
    const k = kind(f.message);
    const cost = f.level === 'FAIL' ? 1 : 0.5;
    const add = (a) => {
      if (seen.has(`${a}|${k}`)) { misses[a].find((x) => x.kind === k).pages++; return; }
      seen.add(`${a}|${k}`);
      misses[a].push({ kind: k, level: f.level, cost, pages: 1, example: f.message.slice(0, 120) });
    };
    if (area) add(area);
    if (A11Y.test(f.message) && area !== 'accessibility') add('accessibility');
  }

  // WPO from the throttled phone, pages other than the 404.
  const real = pages.filter((p) => p.page !== '404' && p.report?.mobile);
  const measured = {};
  const miss = (area, cost, text) => misses[area].push({ kind: text, level: 'MEASURED', cost, pages: 1, example: text });
  const lcp = nums(real, (p) => p.report.mobile.vitals?.lcpMs);
  if (lcp.length) {
    const mid = median(lcp); const worst = Math.max(...lcp);
    measured.lcpMs = { median: Math.round(mid), worst: Math.round(worst) };
    if (mid > 8000) miss('wpo', 3, `throttled phone LCP ${Math.round(mid)} ms on the median page (under 2500)`);
    else if (mid > 4000) miss('wpo', 2, `throttled phone LCP ${Math.round(mid)} ms on the median page (under 2500)`);
    else if (mid > 2500) miss('wpo', 1, `throttled phone LCP ${Math.round(mid)} ms on the median page (under 2500)`);
    if (worst > 4000 && mid <= 4000) miss('wpo', 0.5, `the slowest page's LCP is ${Math.round(worst)} ms`);
  }
  const cls = nums(real, (p) => p.report.mobile.vitals?.cls);
  if (cls.length) {
    const worst = Math.max(...cls); measured.cls = worst;
    if (worst > 0.1) miss('wpo', 1, `layout shift ${worst} (under 0.05)`); else if (worst > 0.05) miss('wpo', 0.5, `layout shift ${worst} (under 0.05)`);
  }
  const inp = nums(real, (p) => p.report.mobile.vitals?.inpMs);
  if (inp.length) {
    const worst = Math.max(...inp); measured.inpMs = Math.round(worst);
    if (worst > 500) miss('wpo', 1, `a tap took ${Math.round(worst)} ms to answer (under 200)`); else if (worst > 200) miss('wpo', 0.5, `a tap took ${Math.round(worst)} ms to answer (under 200)`);
  }
  const loader = nums(real, (p) => p.report.mobile.loaderMs);
  if (loader.length) {
    const worst = Math.max(...loader); measured.loaderMs = Math.round(worst);
    if (worst > 2600) miss('wpo', worst > 6000 ? 2 : 1, `a loading screen held for ${Math.round(worst)} ms (within 2600)`);
  }
  // Measured misses the critic should know about when scoring Accessibility and Responsive.
  const count = (get) => real.filter((p) => get(p.report)).map((p) => p.page);
  const note = (area, list, text) => { if (list.length) miss(area, 0, `${text} (${list.join(', ')})`); };
  note('accessibility', count((r) => r.a11y?.serious > 0), 'serious or critical axe violations');
  note('accessibility', count((r) => r.keyboard && r.keyboard.skipLinkFirst === false), 'no skip link first');
  note('accessibility', count((r) => r.keyboard?.noVisibleFocus?.length || r.keyboard?.invisibleFocus?.length), 'focus stops with no visible focus');
  note('accessibility', count((r) => r.reduced?.hiddenText > 0 || r.reduced?.moving), 'hidden text or motion under reduced motion');
  note('responsive', count((r) => r.mobile?.overflowX || r.small?.overflowX || r.landscape?.overflowX), 'sideways scroll on a phone size');
  note('responsive', count((r) => r.mobile?.smallTargets?.length), 'tap targets under 24 px');
  note('responsive', count((r) => r.landscape && r.landscape.h1Visible === false), 'headline off the first landscape screen');

  const score = (area, top = 8) => Math.max(2, half(top - misses[area].reduce((a, m) => a + m.cost, 0)));
  // A 9 for WPO only when nothing was missed and the main numbers have room to spare.
  const spare = lcp.length && !misses.wpo.length && median(lcp) < 1250 && (measured.cls ?? 0) < 0.025 && (measured.inpMs ?? 0) < 100;
  return {
    scores: { semantics: found.length || audit ? score('semantics') : null, wpo: lcp.length ? score('wpo', spare ? 9 : 8) : null, markup: found.length || audit ? score('markup') : null },
    measured, misses,
  };
}

const LABEL = { semantics: 'Semantics/SEO', wpo: 'WPO', markup: 'Markup/Meta-data', accessibility: 'Accessibility', responsive: 'Responsive' };
export function devMarkdown(r) {
  const lines = ['# Measured developer areas', '', 'Scored by script from the audit and the throttled phone; a critic does not re-score these three.', ''];
  for (const a of ['semantics', 'wpo', 'markup']) {
    lines.push(`**${LABEL[a]}: ${r.scores[a] ?? 'not measured'}**`);
    for (const m of misses(r, a)) lines.push(`- ${m.level === 'MEASURED' ? '' : `${m.level}: `}${m.example}${m.pages > 1 ? ` (${m.pages} times)` : ''}`);
    lines.push('');
  }
  lines.push('Measured misses in the areas a critic scores:', '');
  for (const a of ['accessibility', 'responsive']) {
    lines.push(`**${LABEL[a]}**`);
    const ms = misses(r, a);
    if (!ms.length) lines.push('- none measured');
    for (const m of ms) lines.push(`- ${m.level === 'MEASURED' ? '' : `${m.level}: `}${m.example}${m.pages > 1 ? ` (${m.pages} times)` : ''}`);
    lines.push('');
  }
  return lines.join('\n');
}
const misses = (r, a) => [...r.misses[a]].sort((x, y) => y.cost - x.cost);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  if (args.length < 2) { console.error('usage: node dev.mjs <shots dir> <audit.txt> [--json]'); process.exit(1); }
  let r;
  try { r = devScores(loadShots(path.resolve(args[0])), fs.readFileSync(path.resolve(args[1]), 'utf8')); } catch (e) { console.error(e.message); process.exit(1); }
  console.log(process.argv.includes('--json') ? JSON.stringify(r, null, 2) : devMarkdown(r));
}
