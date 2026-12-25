// The brief a blind critic gets, cut from quality-bar.md, and the hash that says which version it was.
import crypto from 'node:crypto';

export const sha = (parts) => { const h = crypto.createHash('sha256'); for (const p of parts) h.update(p); return h.digest('hex').slice(0, 12); };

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
