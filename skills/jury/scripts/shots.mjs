// Reads what shoot.mjs left in a folder: a list of { page, report }, with report null for a page that failed.
import fs from 'node:fs';
import path from 'node:path';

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
