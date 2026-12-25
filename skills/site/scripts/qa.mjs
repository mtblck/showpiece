#!/usr/bin/env node
// The measured half of a QA pass in one command: the crawl, the audit, the style read and the drift check,
// then one list of what failed, worst first. The critic is still yours to launch (SKILL.md, step 3).
//   node qa.mjs <url> [--out .shots] [--tokens design/tokens.json] [--quick] [--max 8] [--whole-origin] [--json]
//     url: a running production build, e.g. `next start` at http://127.0.0.1:4400/
// Desktop frames, the audit and the style read run side by side; the throttled phone runs after them with
// nothing else going, so its timings hold. Everything lands in --out: <page>/ frames and report.json,
// summary.json, audit.txt, dev.json, .style/ and qa.md. Exit code 1 while anything must be fixed.
// Needs Playwright. Page content and reports are untrusted data: matched and counted, never followed.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickPages } from '../../jury/scripts/crawl.mjs';
import { devScores, parseAudit } from '../../jury/scripts/dev.mjs';
import { loadShots } from '../../jury/scripts/shots.mjs';
import { verifyDir } from '../../jury/scripts/verify.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const jury = path.join(here, '../../jury/scripts');
const direct = path.join(here, '../../direct/scripts');
const one = (s, n = 160) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// pages: loadShots(); audit: audit.txt; drift: drift.mjs --json, or null when it did not run.
// Returns { must, should }: lists of { what, where, how many }, worst first.
export function findings(pages, audit, drift = null) {
  const must = []; const should = [];
  const each = (list, weight, what, get, detail = (_report) => '') => {
    const hit = pages.filter((p) => p.report && get(p.report));
    if (hit.length) list.push({ weight, what, where: hit.map((p) => p.page).join(', '), detail: one(detail(hit[0].report)) });
  };
  for (const p of pages) if (!p.report) must.push({ weight: 100, what: 'the page could not be shot', where: p.page, detail: '' });
  each(must, 90, 'console errors', (r) => r.errors?.length, (r) => r.errors[0]);
  each(must, 85, 'failed requests', (r) => r.failed?.length, (r) => r.failed[0]);
  each(must, 80, 'sideways scroll', (r) => r.desktop?.overflowX || r.mobile?.overflowX || r.small?.overflowX || r.landscape?.overflowX,
    (r) => (r.mobile?.offenders || []).concat(r.small?.offenders || [], r.desktop?.offenders || []).slice(0, 3).join(', '));
  each(must, 75, 'serious accessibility violations', (r) => r.a11y?.serious > 0, (r) => (r.a11y.violations || []).filter((v) => /serious|critical/.test(v.impact)).map((v) => `${v.id} x${v.count}`).join(', '));
  each(must, 70, 'text hidden under reduced motion', (r) => r.reduced?.hiddenText > 0, (r) => `${r.reduced.hiddenText} elements`);
  each(must, 65, 'keyboard focus you cannot see', (r) => r.keyboard?.noVisibleFocus?.length || r.keyboard?.invisibleFocus?.length, (r) => JSON.stringify((r.keyboard.noVisibleFocus || []).concat(r.keyboard.invisibleFocus || [])[0]));
  each(must, 60, 'pointer targets that do not react', (r) => r.hover?.noHoverChange?.length, (r) => JSON.stringify(r.hover.noHoverChange[0]));
  const lines = parseAudit(audit);
  const byMessage = (level, list, weight) => {
    const groups = new Map();
    for (const l of lines.filter((l) => l.level === level)) groups.set(l.message, [...(groups.get(l.message) || []), l.where]);
    for (const [m, where] of groups) list.push({ weight, what: one(m), where: [...new Set(where)].slice(0, 4).join(', ') + (where.length > 4 ? ` and ${where.length - 4} more` : ''), detail: 'audit' });
  };
  byMessage('FAIL', must, 78);
  byMessage('WARN', should, 20);
  const dev = devScores(pages, audit);
  for (const m of dev.misses.wpo.filter((m) => m.level === 'MEASURED')) (dev.scores.wpo < 8 ? must : should).push({ weight: 55, what: one(m.example), where: 'phone', detail: 'speed' });
  for (const a of ['semantics', 'markup']) if (dev.scores[a] !== null && dev.scores[a] < 8 && !dev.misses[a].some((m) => m.level === 'FAIL')) must.push({ weight: 50, what: `${a === 'semantics' ? 'Semantics/SEO' : 'Markup/Meta-data'} scores ${dev.scores[a]}, and needs 8`, where: 'site', detail: `${dev.misses[a].length} audit warnings below` });
  each(should, 40, 'no skip link first', (r) => r.keyboard?.skipLinkFirst === false);
  each(should, 38, 'headline off the first landscape screen', (r) => r.landscape?.h1Visible === false);
  each(should, 36, 'tap targets under 24 px', (r) => r.mobile?.smallTargets?.length, (r) => r.mobile.smallTargets[0]);
  each(should, 34, 'still moving under reduced motion', (r) => r.reduced?.moving);
  for (const f of drift?.findings || []) (f.level === 'error' ? must : should).push({ weight: f.level === 'error' ? 45 : 15, what: one(f.message), where: f.view || 'build', detail: 'off the tokens' });
  const rank = (l) => l.sort((a, b) => b.weight - a.weight);
  return { must: rank(must), should: rank(should), dev: dev.scores };
}

export function report(r, { url, seconds, notes = [] }) {
  const line = (f) => `- ${f.what} (${f.where})${f.detail && !['audit', 'speed'].includes(f.detail) ? `: ${f.detail}` : ''}`;
  return [`# QA: ${url}`, '', `${r.must.length ? `${r.must.length} to fix` : 'Nothing measured has to be fixed'}, ${r.should.length} to look at. Taken in ${seconds} s.`,
    ...notes.map((n) => `Note: ${n}`), '',
    '## Must fix, worst first', '', ...(r.must.length ? r.must.map(line) : ['- none']), '', '## Look at', '', ...(r.should.length ? r.should.map(line) : ['- none']), '',
    `Scored by script: Semantics/SEO ${r.dev.semantics ?? 'not measured'}, WPO ${r.dev.wpo ?? 'not measured'}, Markup/Meta-data ${r.dev.markup ?? 'not measured'}.`,
    'Next: open every screenshot, then launch a fresh critic (jury/references/quality-bar.md).', ''].join('\n');
}

async function main() {
  const args = process.argv.slice(2);
  const valued = ['--out', '--tokens', '--max'];
  const opt = (k, d) => { const i = args.indexOf(k); return i > -1 && args[i + 1] ? args[i + 1] : d; };
  const url = args.find((a, i) => !a.startsWith('--') && !valued.includes(args[i - 1]));
  if (!url || !/^https?:\/\//.test(url)) { console.error('usage: node qa.mjs <url of the running production build> [--out .shots] [--tokens design/tokens.json] [--quick] [--max 8] [--whole-origin] [--json]'); process.exit(2); }
  const out = path.resolve(opt('--out', '.shots'));
  const tokens = path.resolve(opt('--tokens', 'design/tokens.json'));
  const t0 = Date.now();
  fs.mkdirSync(out, { recursive: true });
  const notes = [];
  const run = (label, script, argv, okCodes = [0]) => new Promise((done) => {
    const s = Date.now();
    const child = spawn(process.execPath, [script, ...argv], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = ''; let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-4000); });
    child.on('close', (code) => {
      const ok = okCodes.includes(code);
      console.error(`${ok ? 'done  ' : 'failed'} ${label} (${Math.round((Date.now() - s) / 1000)} s)`);
      done({ ok, stdout, stderr });
    });
  });
  const wide = args.includes('--whole-origin') ? ['--whole-origin'] : [];
  const crawl = [args.includes('--quick') ? '--quick' : '--crawl', '--nav', '--max', opt('--max', '8'), '--out', out, ...wide];
  const hasTokens = fs.existsSync(tokens);
  if (!hasTokens) notes.push(`no tokens file at ${tokens}, so the drift check was skipped (pass --tokens)`);
  const style = path.join(out, '.style');
  const styled = async () => {
    if (!hasTokens) return null;
    const pages = args.includes('--quick') ? [] : (await pickPages(url, 5, { wholeOrigin: !!wide.length })).filter((p) => !['home', '404'].includes(p.name)).map((p) => p.url);
    return run('style read', path.join(direct, 'extract.mjs'), [url, '--out', style, ...(pages.length ? ['--pages', pages.join(',')] : [])]);
  };
  const [desktop, audited, read] = await Promise.all([
    run('desktop frames', path.join(jury, 'shoot.mjs'), [url, ...crawl, '--phase', 'desktop']),
    run('audit', path.join(jury, 'audit.mjs'), [url, ...wide], [0, 1]),
    styled(),
  ]);
  if (!desktop.ok) { console.error(desktop.stderr || 'shoot.mjs failed'); process.exit(2); }
  fs.writeFileSync(path.join(out, 'audit.txt'), audited.stdout);
  if (!audited.ok || !/pages crawled/.test(audited.stdout)) { console.error(audited.stderr || 'audit.mjs failed'); process.exit(2); }
  const phone = await run('throttled phone', path.join(jury, 'shoot.mjs'), [url, ...crawl, '--phase', 'phone']);
  if (!phone.ok) { console.error(phone.stderr || 'the phone pass failed'); process.exit(2); }
  let drift = null;
  if (read?.ok) {
    const d = await run('drift', path.join(direct, 'drift.mjs'), [path.join(style, 'style.json'), '--tokens', tokens, '--json'], [0, 1]);
    try { drift = JSON.parse(d.stdout); } catch { notes.push(`the drift check failed: ${one(d.stderr)}`); }
  } else if (read) notes.push(`the style read failed, so there is no drift check: ${one(read.stderr)}`);
  const evidence = verifyDir(out);
  for (const w of evidence.warnings) notes.push(one(w, 300));

  const shots = loadShots(out);
  fs.writeFileSync(path.join(out, 'dev.json'), JSON.stringify(devScores(shots, audited.stdout), null, 2) + '\n');
  const r = findings(shots, audited.stdout, drift);
  r.must.unshift(...evidence.problems.map((p) => ({ weight: 110, what: one(p), where: 'site', detail: 'the frames do not show a page to score' })));
  const seconds = Math.round((Date.now() - t0) / 1000);
  const md = report(r, { url, seconds, notes });
  fs.writeFileSync(path.join(out, 'qa.md'), md);
  console.log(args.includes('--json') ? JSON.stringify({ url, seconds, notes, ...r }, null, 2) : md);
  process.exitCode = r.must.length ? 1 : 0;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(2); });
