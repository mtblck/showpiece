#!/usr/bin/env node
// Blind before-and-after comparison of two versions of the skills (evals/README.md).
//   node compare.mjs sheets <before dir> <after dir> --out <dir>
//     Each dir holds one shoot.mjs crawl per brief. Writes <out>/<brief>-1.png and -2.png, the same two sites
//     with the sides swapped, and <out>-key.json, which side is which. Needs Playwright's Chromium.
//   node compare.mjs tally <answers.json> <key.json>
//     answers: { "<brief>-1": "left" | "right", ... }. Zero-dependency.
import fs from 'node:fs';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';

// The hero, the middle and the end on a desktop, and the first two phone screens.
export function pickFrames(names) {
  const scroll = names.filter((n) => /^d-\d\d-scroll\.png$/.test(n)).sort();
  return ['d-01-hero.png', scroll[Math.floor((scroll.length - 1) / 2)], scroll.at(-1), 'm-01-hero.png', 'm-02-scroll.png']
    .filter((n, i, all) => n && names.includes(n) && all.indexOf(n) === i);
}

export function tally(answers, key) {
  const briefs = [...new Set(Object.keys(key).map((k) => k.replace(/-[12]$/, '')))];
  const rows = briefs.map((brief) => {
    const votes = [1, 2].map((n) => key[`${brief}-${n}`]?.[answers[`${brief}-${n}`]]);
    return { brief, winner: votes.some((v) => !v) ? 'missing' : votes[0] === votes[1] ? votes[0] : 'tie' };
  });
  const count = (w) => rows.filter((r) => r.winner === w).length;
  return { rows, before: count('before'), after: count('after'), ties: count('tie'), missing: count('missing') };
}

async function sheets(before, after, out) {
  const { launch } = await import('../skills/jury/scripts/browser.mjs');
  const frames = (dir, brief) => { const d = path.join(dir, brief, 'home'); return fs.existsSync(path.join(d, 'd-01-hero.png')) ? pickFrames(fs.readdirSync(d)).map((f) => path.join(d, f)) : []; };
  const briefs = fs.readdirSync(before).filter((b) => /^[a-z0-9-]+$/i.test(b) && frames(before, b).length && fs.existsSync(path.join(after, b)) && frames(after, b).length).sort();
  if (!briefs.length) throw new Error('no brief has a home page shot in both folders');
  fs.mkdirSync(out, { recursive: true });
  const browser = await launch();
  const key = {};
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
    for (const brief of briefs) {
      const first = randomInt(2) ? ['before', 'after'] : ['after', 'before'];
      for (const [n, [left, right]] of [first, [...first].reverse()].entries()) {
        const col = (side) => frames(side === 'before' ? before : after, brief).map((f) => `<img class="${path.basename(f)[0]}" src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}">`).join('');
        await page.setContent(`<style>body{margin:0}main{display:flex;gap:32px;padding:24px;width:1552px;background:#777;color:#fff;font:600 24px system-ui}section{width:760px}img{display:inline-block;vertical-align:top;margin:12px 12px 0 0}.d{width:760px}.m{width:300px}</style><main><section>Left<br>${col(left)}</section><section>Right<br>${col(right)}</section></main>`);
        await page.locator('main').screenshot({ path: path.join(out, `${brief}-${n + 1}.png`) });
        key[`${brief}-${n + 1}`] = { left, right };
      }
    }
  } finally { await browser.close(); }
  fs.writeFileSync(`${out}-key.json`, JSON.stringify(key, null, 2) + '\n');
  console.log(`${briefs.length * 2} sheets in ${out} for ${briefs.join(', ')}. The key is in ${out}-key.json: don't show it to the judge.`);
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const at = args.indexOf('--out');
  const files = args.filter((a, i) => !a.startsWith('--') && (at < 0 || i !== at + 1)).map((f) => path.resolve(f));
  if (cmd === 'sheets' && files.length === 2 && args[at + 1] && at > -1) return sheets(...files, path.resolve(args[at + 1]));
  if (cmd === 'tally' && files.length === 2) {
    const t = tally(...files.map((f) => JSON.parse(fs.readFileSync(f, 'utf8'))));
    for (const r of t.rows) console.log(`${r.brief.padEnd(14)} ${r.winner}`);
    console.log(`\nafter ${t.after}, before ${t.before}, ties ${t.ties}${t.missing ? `, ${t.missing} without both answers` : ''}`);
    return;
  }
  throw new Error('usage: node compare.mjs sheets <before dir> <after dir> --out <dir> | tally <answers.json> <key.json>');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(1); });
