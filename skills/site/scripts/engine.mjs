#!/usr/bin/env node
// Copies the motion engine (templates/engine) into a project, so nobody retypes it from a reference.
//   node engine.mjs <project dir> [--stack next|astro|core] [--gl] [--src src] [--force] [--dry-run]
// Writes <src>/engine/ (the core and the stack's adapter; core has none) and <src>/styles/tokens.css and
// engine.css. --gl adds the WebGL module; without it, the lines marked "// GL" in index.ts are left out.
// Files that exist are kept and listed, unless --force. Zero-dependency.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const from = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'engine');
const STACKS = { next: ['adapters/next.tsx', 'next.tsx'], astro: ['adapters/astro.ts', 'astro.ts'], core: null };

export const withoutGL = (code) => code.split('\n').filter((l) => !/\/\/ GL\s*$/.test(l) && !/^\/\/ No WebGL\?/.test(l)).join('\n');

// [{ to, body }] for a project, paths relative to its source folder.
export function files({ stack = 'core', gl = false } = {}) {
  const read = (f) => fs.readFileSync(path.join(from, f), 'utf8');
  const out = fs.readdirSync(from).filter((f) => f.endsWith('.ts')).sort()
    .map((f) => ({ to: `engine/${f}`, body: f === 'index.ts' && !gl ? withoutGL(read(f)) : read(f) }));
  if (gl) for (const f of ['index.ts', 'shaders.ts']) out.push({ to: `engine/gl/${f}`, body: read(`gl/${f}`) });
  if (STACKS[stack]) out.push({ to: `engine/${STACKS[stack][1]}`, body: read(STACKS[stack][0]) });
  for (const f of ['tokens.css', 'engine.css']) out.push({ to: `styles/${f}`, body: read(`css/${f}`) });
  return out;
}

function main() {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf(k); return i > -1 ? args[i + 1] : d; };
  const dir = args.find((a, i) => !a.startsWith('--') && !['--stack', '--src'].includes(args[i - 1]));
  const stack = opt('--stack', 'core');
  if (!dir || !Object.hasOwn(STACKS, stack)) { console.error('usage: node engine.mjs <project dir> [--stack next|astro|core] [--gl] [--src src] [--force] [--dry-run]'); process.exit(2); }
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) { console.error(`No project folder at ${dir}: scaffold it first`); process.exit(2); }
  const src = path.resolve(dir, opt('--src', 'src') || 'src');
  if (path.relative(path.resolve(dir), src).startsWith('..')) { console.error('--src stays inside the project'); process.exit(2); }
  const dry = args.includes('--dry-run');
  let kept = 0;
  for (const f of files({ stack, gl: args.includes('--gl') })) {
    const to = path.join(src, f.to);
    const name = path.relative(process.cwd(), to);
    if (fs.existsSync(to) && !args.includes('--force')) { if (fs.readFileSync(to, 'utf8') !== f.body) { kept++; console.log(`kept   ${name} (it differs; --force replaces it)`); } else console.log(`same   ${name}`); continue; }
    if (!dry) { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, f.body); }
    console.log(`${dry ? 'would write' : 'wrote '} ${name}`);
  }
  console.log(`\n${kept ? `${kept} file${kept === 1 ? '' : 's'} of yours kept. ` : ''}Install: npm i gsap lenis${args.includes('--gl') ? ' ogl' : ''}. Then make it yours: tokens.css, the loader and the transition (references/engine.md).`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
