import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAudit, devScores, devMarkdown } from '../dev.mjs';

const page = (name, mobile, extra = {}) => ({ page: name, report: { mobile: { vitals: {}, ...mobile }, ...extra } });
const fast = { vitals: { lcpMs: 900, cls: 0.01, inpMs: 40 } };

test('audit lines are parsed, and anything else is ignored', () => {
  const a = parseAudit('FAIL  /   missing <title>\nWARN  site  no robots.txt\nnot a finding\n2 FAIL, 1 WARN\n');
  assert.deepEqual(a.map((x) => [x.level, x.where, x.message]), [['FAIL', '/', 'missing <title>'], ['WARN', 'site', 'no robots.txt']]);
  assert.deepEqual(parseAudit(undefined), []);
});

test('a clean, fast site gets 8s and a 9 for WPO; nothing measured gets no score', () => {
  const r = devScores([page('home', fast), page('404', { vitals: { lcpMs: 99999 } })], '0 FAIL, 0 WARN\n');
  assert.deepEqual(r.scores, { semantics: 8, wpo: 9, markup: 8 });
  assert.deepEqual(devScores([], '').scores, { semantics: null, wpo: null, markup: null });
});

test('each kind of miss costs once, however many pages repeat it', () => {
  const audit = [
    'FAIL  /       0 <h1> elements (want exactly 1)', 'FAIL  /about  0 <h1> elements (want exactly 1)', 'WARN  site  no sitemap',
    'FAIL  /       img without alt: /a.png', 'FAIL  /       img without alt: /b.png', 'WARN  /  missing og:image',
    'WARN  /       JS 412 KB gzipped (aim < 300 KB; lazy-load heavy libraries)', 'FAIL  /  placeholder content: /lorem/',
    'FAIL  /       viewport blocks zoom ("user-scalable=no"): remove user-scalable=no and maximum-scale',
  ].join('\n');
  const r = devScores([page('home', { vitals: { lcpMs: 3000, cls: 0.2, inpMs: 600 }, loaderMs: 7000 })], audit);
  assert.equal(r.scores.semantics, 6.5); // one FAIL kind, one WARN
  assert.equal(r.scores.markup, 6.5);    // alt once (a FAIL), og:image (a WARN)
  assert.equal(r.scores.wpo, 2.5);       // JS 0.5, LCP 1, CLS 1, tap 1, loader 2
  assert.equal(r.misses.semantics[0].pages, 2);
  assert.equal(r.misses.markup.find((m) => /alt/.test(m.kind)).pages, 2);
  assert.ok(r.misses.accessibility.some((m) => /alt/.test(m.example)));
  assert.ok(r.misses.responsive.some((m) => /blocks zoom/.test(m.example)));
  assert.equal(r.misses.semantics.some((m) => /placeholder/.test(m.example)), false, 'content findings stay with the critic');
});

test('WPO grades the median page and notes one slow page; the floor is 2', () => {
  const pages = [page('a', { vitals: { lcpMs: 1500 } }), page('b', { vitals: { lcpMs: 1800 } }), page('c', { vitals: { lcpMs: 5200 } })];
  const r = devScores(pages, '');
  assert.equal(r.scores.wpo, 7.5);
  assert.deepEqual(r.measured.lcpMs, { median: 1800, worst: 5200 });
  const slow = devScores([page('a', { vitals: { lcpMs: 43500, cls: 0.4, inpMs: 1168 }, loaderMs: 9000 })], 'WARN / JS 900 KB gzipped\nWARN / page weight ~9000 KB (aim < 3 MB)');
  assert.equal(slow.scores.wpo, 2);
});

test('measured accessibility and responsive misses are listed for the critic, with no score', () => {
  const r = devScores([page('home', { ...fast, overflowX: true, smallTargets: ['a 10x10'] }, { a11y: { serious: 2 }, keyboard: { skipLinkFirst: false }, landscape: { h1Visible: false } })], '');
  const md = devMarkdown(r);
  assert.match(md, /serious or critical axe violations \(home\)/);
  assert.match(md, /no skip link first \(home\)/);
  assert.match(md, /sideways scroll on a phone size \(home\)/);
  assert.match(md, /headline off the first landscape screen \(home\)/);
  assert.equal(r.scores.accessibility, undefined);
});
