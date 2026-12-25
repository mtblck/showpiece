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
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyDir } from './verify.mjs';
import { CATS, DEV, AWARDS, WEIGHTS, compute, criticOf, isScore, markdown, name, round, validate, weighted } from './fit.mjs';
import { criticBrief, sha } from './brief.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const START = '<!-- calibrate:start -->';
const END = '<!-- calibrate:end -->';
export function replaceBlock(doc, body) {
  const a = doc.indexOf(START);
  const b = doc.indexOf(END);
  if (a < 0 || b < a) return null;
  return `${doc.slice(0, a + START.length)}\n${body}\n${doc.slice(b)}`;
}

export const hostOf = (u) => new URL(u).hostname.replace(/^www\./, '');

// A hash of the scripts that make the evidence: when it changes, earlier captures are stale.
export function scriptsHash(dir = here) {
  return sha(['shoot.mjs', 'shoot-page.mjs', 'arrive.mjs', 'probes.mjs', 'strips.mjs', 'crawl.mjs', 'loader.mjs', 'gate.mjs', 'browser.mjs', 'audit.mjs'].map((f) => { try { return fs.readFileSync(path.join(dir, f)); } catch { return ''; } }));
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

// A critic gets its own files and nothing else. Without --strict-mcp-config it also loads every connector on
// the account: on Dec 25 2026 that was 414 tool descriptions and about 335,000 tokens before the first image,
// so critics had their reading condensed to a summary part way and scored from that. With auto-compaction
// off, a critic that runs out of room fails instead, which a score can't hide.
export function runClaude(args, { cwd, limitMs }) {
  return new Promise((done) => {
    const child = spawn('claude', [...args, '--strict-mcp-config'], { cwd, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ENABLE_CLAUDEAI_MCP_SERVERS: 'false', DISABLE_AUTO_COMPACT: '1' } });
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
export function whoAmI() {
  const r = spawnSync('claude', ['auth', 'status'], { encoding: 'utf8', timeout: 30000 });
  return r.error || typeof r.stdout !== 'string' ? null : readAuthStatus(r.stdout);
}
// A refusal that every later pass would get too: stop instead of asking again.
export const ACCOUNT_STOP = /spend limit|usage limit|credit balance|not signed in|isn.t signed in|authentication|invalid api key|please run \/login/i;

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
      if (kept.scores && kept.evidence === j.evidence && kept.brief === briefHash && kept.pack === pack && kept.isolated && (!model || kept.model === model)) { results.push({ ...kept, reused: true }); return; }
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
      evidence: j.evidence, brief: briefHash, pack, isolated: true, scored: new Date().toISOString().slice(0, 10), account: login?.plan || 'unknown' };
    // What the critic's own session said comes first: stderr can end on a notice that isn't the reason.
    if (!scores) entry.error = res.status === 0 ? 'the reply had no score line with all four criteria' : lastLine(typeof reply?.result === 'string' ? reply.result : '') || lastLine(res.stderr) || `exit ${res.status}`;
    fs.writeFileSync(path.join(j.dir, 'critics', `pass-${j.pass}.md`), text || '');
    fs.writeFileSync(file, JSON.stringify(entry, null, 2) + '\n');
    log(`${j.host} pass ${j.pass}: ${scores ? `overall ${scores.overall}` : `failed, ${entry.error}`} in ${seconds} s`);
    if (!scores && !stopped && ACCOUNT_STOP.test(`${entry.error} ${lastLine(res.stderr)}`)) { stopped = entry.error; log(`Stopping: the account refused a pass (${entry.error}). No more passes will be asked.`); }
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
    // The original author's runs were scored with other scripts: they are history, never rescored here.
    if (r.scripts === 'original') continue;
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
