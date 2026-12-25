// Adapted from juliobsz/skills jury/scripts/browser.mjs (MIT, see NOTICE).
// Resolve a Chromium for Playwright without forcing a download: bundled → any cached build →
// system Chrome/Edge. Requires `playwright` (or `playwright-core`) resolvable from the project.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';

const req = createRequire(path.join(process.cwd(), 'noop.js'));
async function loadPlaywright() {
  for (const name of ['playwright', 'playwright-core']) {
    try { return await import(req.resolve(name).replace(/\\/g, '/').replace(/^([A-Za-z]):/, 'file:///$1:')); } catch {}
    try { return await import(name); } catch {}
  }
  console.error('Playwright not found. Run in the project: npm i -D playwright');
  process.exit(1);
}

function cachedChromes() {
  const roots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'ms-playwright'),
    path.join(os.homedir(), '.cache', 'ms-playwright'),
    path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'),
  ].filter(Boolean);
  const found = [];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const dir of fs.readdirSync(root).filter((d) => /^chromium-\d+/.test(d)).sort().reverse()) {
      for (const rel of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux64/chrome', 'chrome-linux/chrome',
        'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
        const p = path.join(root, dir, rel);
        if (fs.existsSync(p)) found.push(p);
      }
    }
  }
  return found;
}

// gpu: draw WebGL on the machine's own graphics card, not the software renderer headless Chromium
// falls back to. Sites built on a 3D canvas can refuse the software renderer ("browser not
// supported") or never finish loading on it. Only macOS (Metal) has it, where it was measured
// (Dec 9 2026, an M3 Pro: "ANGLE Metal Renderer" against "SwiftShader"); elsewhere the software
// renderer stays, since a server or CI box has no card to use. shoot.mjs asks for it; the scripts
// that only draw sheets or read styles don't.
export async function launch({ gpu = false } = {}) {
  const pw = await loadPlaywright();
  const chromium = pw.chromium || pw.default?.chromium;
  const args = gpu && process.platform === 'darwin'
    ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  try { return await chromium.launch({ args }); } catch {}
  for (const executablePath of cachedChromes()) {
    try { return await chromium.launch({ executablePath, args }); } catch {}
  }
  for (const channel of ['chrome', 'msedge']) {
    try { return await chromium.launch({ channel, args }); } catch {}
  }
  console.error('No Chromium found. Run: npx playwright install chromium');
  process.exit(1);
}

// The browser as one page's shoot sees it: it opens contexts, and closeAll() closes those and no others,
// so a page that fails can't close what the pages beside it are still using.
export function ownContexts(browser) {
  const opened = [];
  return {
    async newContext(options) { const c = await browser.newContext(options); opened.push(c); return c; },
    async closeAll() { for (const c of opened.splice(0)) await c.close().catch(() => {}); },
  };
}
