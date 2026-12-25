#!/usr/bin/env node
// Shoots the style frames (references/frames.md): each concept's hero and one echo section at 1440 x 900 and
// 390 x 844, and boards that set them side by side for the choice. Measures the display face, ground color and
// layout rule of each, and warns when two concepts are the same design under different words.
// Needs Playwright's Chromium. JavaScript is off, and only files inside the project load.
//
// Usage: node frames.mjs [project dir] [--out <dir>] [--json]
// Reads design/frames/*.html and writes PNGs to design/frames/shots/ unless --out says otherwise:
//   <a>-desktop-hero.png and so on, board-desktop.png, board-phone.png, and one board per pair in both orders
//   (pair-a-b.png has a on the left, pair-b-a.png has b), for a critic that picks between two.
// Exit code 1 when a frame is missing something or two concepts look alike, 2 when it can't run.

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { resolve, join, relative, isAbsolute, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { launch } from '../../jury/scripts/browser.mjs'
import { alike } from './lib.mjs'

const VIEWS = [['desktop', 1440, 900], ['phone', 390, 844]]

async function main() {
  const args = process.argv.slice(2)
  const outAt = args.indexOf('--out')
  const root = resolve(args.find((a, i) => !a.startsWith('--') && (outAt < 0 || i !== outAt + 1)) ?? '.')
  const dir = join(root, 'design', 'frames')
  const names = existsSync(dir) && statSync(dir).isDirectory() ? readdirSync(dir).filter((f) => /^[a-z0-9-]+\.html$/i.test(f)).sort() : []
  if (names.length < 2) {
    console.error(`${names.length} style frames in ${dir}: write one per concept from the direct skill's templates/frame.html`)
    process.exit(2)
  }
  const out = outAt >= 0 && args[outAt + 1] ? resolve(args[outAt + 1]) : join(dir, 'shots')
  mkdirSync(out, { recursive: true })
  const browser = await launch()
  const inside = (p) => { const r = relative(root, p); return r !== '..' && !r.startsWith('..' + sep) && !isAbsolute(r) }
  const problems = []
  const concepts = []
  try {
    for (const f of names.slice(0, 6)) {
      const name = f.replace(/\.html$/i, '').toLowerCase()
      const html = readFileSync(join(dir, f), 'utf8')
      if (/\{\{[^}]+\}\}|lorem ipsum/i.test(html)) problems.push(`${f}: a template placeholder or lorem ipsum is left`)
      const concept = { name }
      for (const [view, width, height] of VIEWS) {
        const context = await browser.newContext({ viewport: { width, height }, javaScriptEnabled: false, reducedMotion: 'reduce' })
        // Page files are data: nothing from the network, and no local file outside the project.
        await context.route('**/*', (r) => {
          const u = r.request().url()
          let ok = u.startsWith('data:')
          if (u.startsWith('file:')) { try { ok = inside(fileURLToPath(u)) } catch { ok = false } }
          if (!ok) problems.push(`${f}: ${u.slice(0, 100)} was not loaded (use a file in the project)`)
          return ok ? r.continue() : r.abort()
        })
        const page = await context.newPage()
        await page.goto(pathToFileURL(join(dir, f)).href, { waitUntil: 'load' })
        await page.waitForTimeout(300)
        for (const part of ['hero', 'echo']) {
          const el = await page.$(`[data-frame="${part}"]`)
          if (!el) { if (view === 'desktop') problems.push(`${f}: no <section data-frame="${part}">`); continue }
          await el.scrollIntoViewIfNeeded()
          const b = await el.boundingBox()
          await page.screenshot({ path: join(out, `${name}-${view}-${part}.png`), fullPage: true, clip: { x: 0, y: b.y + await page.evaluate(() => scrollY), width, height } })
        }
        const m = await page.evaluate(() => {
          const h = document.querySelector('[data-frame="hero"] h1, h1')
          const hero = document.querySelector('[data-frame="hero"]')
          const cx = document.createElement('canvas').getContext('2d')
          let ground = null
          for (let n = hero; n && !ground; n = n.parentElement) {
            cx.clearRect(0, 0, 1, 1); cx.fillStyle = getComputedStyle(n).backgroundColor; cx.fillRect(0, 0, 1, 1)
            const d = cx.getImageData(0, 0, 1, 1).data
            if (d[3] > 128) ground = [d[0], d[1], d[2]]
          }
          const { layout, signature } = document.documentElement.dataset
          // A face that isn't in the project falls back without a word, and the frame then shows another design.
          const face = h ? getComputedStyle(h).fontFamily.split(',')[0].replace(/["']/g, '').trim() : null
          const wide = (f) => { cx.font = `80px ${f}`; return cx.measureText('Hamburgefonstiv 0123').width }
          const generic = /^(system-ui|serif|sans-serif|monospace|cursive|ui-[\w-]+|-apple-system|BlinkMacSystemFont)$/i.test(face ?? '')
          const loaded = !face || generic || ['monospace', 'serif'].some((f) => wide(`"${face}", ${f}`) !== wide(f))
          return { layout, signature, loaded, face, ground: ground ?? [255, 255, 255], overflow: document.documentElement.scrollWidth > innerWidth + 1 }
        })
        if (m.overflow) problems.push(`${f}: scrolls sideways at ${width} px`)
        if (!m.loaded) problems.push(`${f}: "${m.face}" didn't load, so the frame shows a fallback font. Add an @font-face with a file in the project`)
        if (view === 'desktop') {
          Object.assign(concept, m)
          for (const k of ['layout', 'signature']) if (!m[k]) problems.push(`${f}: <html> has no data-${k}`)
          if (!m.face) problems.push(`${f}: the hero has no <h1>`)
        }
        await context.close()
      }
      concepts.push(concept)
    }
    // Boards: labeled with the letter only, so the choice is made on the picture and not on the pitch.
    const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 }, javaScriptEnabled: false })).newPage()
    const img = (n, view, part) => { const p = join(out, `${n}-${view}-${part}.png`); return existsSync(p) ? `<img src="data:image/png;base64,${readFileSync(p).toString('base64')}">` : '' }
    const board = async (file, list, label, views, colW) => {
      const cols = list.map((n, i) => `<div style="width:${colW}px"><b>${label(n, i)}</b>${views.map((v) => ['hero', 'echo'].map((p) => img(n, v, p)).join('')).join('')}</div>`).join('')
      await page.setContent(`<style>body{margin:0}main{display:flex;gap:24px;padding:24px;width:max-content;background:#777;font:600 28px system-ui;color:#fff}img{display:block;width:100%;margin-top:12px}</style><main>${cols}</main>`)
      await page.locator('main').screenshot({ path: join(out, file) })
    }
    const all = concepts.map((c) => c.name)
    await board('board-desktop.png', all, (n) => n.toUpperCase(), ['desktop'], 640)
    await board('board-phone.png', all, (n) => n.toUpperCase(), ['phone'], 300)
    for (const a of all) for (const b of all) if (a !== b) await board(`pair-${a}-${b}.png`, [a, b], (_, i) => (i ? 'Right' : 'Left'), ['desktop'], 740)
  } finally {
    await browser.close()
  }
  const twins = alike(concepts)
  const result = { concepts, problems: [...new Set(problems)], alike: twins }
  writeFileSync(join(out, 'frames.json'), JSON.stringify(result, null, 2) + '\n')
  if (args.includes('--json')) console.log(JSON.stringify(result, null, 2))
  else {
    console.log(`${concepts.length} concepts in ${relative(process.cwd(), out) || '.'}: board-desktop.png, board-phone.png and the pairs`)
    for (const c of concepts) console.log(`  ${c.name}: ${c.layout || 'no layout rule'}; ${c.face ?? 'no headline'} on rgb(${c.ground.join(', ')}); ${c.signature || 'no signature'}`)
    for (const p of [...result.problems, ...twins]) console.log(`fix  ${p}`)
  }
  process.exitCode = result.problems.length || twins.length ? 1 : 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message.split('\n')[0]); process.exit(2) })
