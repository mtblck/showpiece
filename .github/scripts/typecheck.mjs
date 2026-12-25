// Type-checks the plugin's scripts as plain JavaScript and fails on the errors that are always bugs: a
// module, export or name that doesn't exist, and a call with the wrong number of arguments. The rest of
// what TypeScript says about untyped code that runs partly inside a web page is noise, so it is counted,
// not shown (--all shows it). Needs typescript and @types/node: npm i --no-save typescript @types/node
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const BUGS = new Set(['TS1192', 'TS2304', 'TS2305', 'TS2307', 'TS2448', 'TS2459', 'TS2551', 'TS2552', 'TS2554', 'TS2555', 'TS2613', 'TS2614', 'TS2724']);
const require = createRequire(path.join(process.cwd(), 'noop.js'));
let tsc; let types;
try {
  tsc = path.join(path.dirname(require.resolve('typescript/package.json')), 'bin/tsc');
  types = path.dirname(path.dirname(require.resolve('@types/node/package.json')));
} catch { console.error('typescript or @types/node is missing: npm i --no-save typescript @types/node'); process.exit(2); }

const files = fs.readdirSync('skills').map((s) => path.join('skills', s, 'scripts')).filter((d) => fs.existsSync(d))
  .flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith('.mjs')).map((f) => path.join(d, f)));
const r = spawnSync(process.execPath, [tsc, '--allowJs', '--checkJs', '--noEmit', '--strict', 'false', '--target', 'es2024', '--lib', 'es2024,dom,dom.iterable',
  '--module', 'nodenext', '--moduleResolution', 'nodenext', '--skipLibCheck', '--typeRoots', types, '--types', 'node', '--pretty', 'false', ...files], { encoding: 'utf8' });
const errors = r.stdout.split('\n').filter((l) => /error TS\d+/.test(l));
// tsc itself failing (a bad option, a crash) must not read as a pass.
if (r.status !== 0 && !errors.some((l) => l.startsWith('skills'))) { console.error(r.stdout || r.stderr || 'tsc did not run'); process.exit(2); }
const bugs = errors.filter((l) => BUGS.has(/error (TS\d+)/.exec(l)[1]));
for (const l of process.argv.includes('--all') ? errors : bugs) console.log(l);
console.log(`${files.length} scripts checked: ${bugs.length} broken references or calls (${errors.length - bugs.length} other type notes left out)`);
process.exit(bugs.length ? 1 : 0);
