#!/usr/bin/env node
// Shoots a project's grey-box wireframes at 1440 and 390 px: the whole page at each width with its labels, and
// each <section data-section> on its own without them, for the wireframe review in references/wireframes.md.
// Needs Playwright's Chromium. JavaScript and network are off: the wireframe is a static local file.
//
// Usage: node wireframes.mjs [project dir] [--out <dir>]
// Reads design/wireframes.html (or the path on a "Wireframes:" line in DESIGN.md) and writes PNGs to
// design/wireframes/ unless --out says otherwise. Writes nothing else.

import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { resolve, join, relative, isAbsolute } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'

const args = process.argv.slice(2)
const outAt = args.indexOf('--out')
const root = resolve(args.find((a, i) => !a.startsWith('--') && (outAt < 0 || i !== outAt + 1)) ?? '.')
if (!existsSync(root) || !statSync(root).isDirectory()) {
  console.error(`No project folder at ${root}`)
  process.exit(2)
}
const inside = (p) => !relative(root, p).startsWith('..') && !isAbsolute(relative(root, p))

let file = join(root, 'design', 'wireframes.html')
const designPath = join(root, 'DESIGN.md')
if (existsSync(designPath)) {
  const m = /^\s*[-*]?\s*\**Wireframes\**\s*:\s*`?([^`\s]+\.html)`?/mi.exec(readFileSync(designPath, 'utf8'))
  if (m) file = resolve(root, m[1])
}
if (!inside(file)) {
  console.error('The "Wireframes:" path in DESIGN.md points outside the project')
  process.exit(2)
}
if (!existsSync(file)) {
  console.error(`No wireframes at ${relative(root, file)}: write them from the direct skill's templates/wireframes.html`)
  process.exit(2)
}
const out = outAt >= 0 && args[outAt + 1] ? resolve(args[outAt + 1]) : join(root, 'design', 'wireframes')

async function loadPlaywright() {
  for (const from of [process.cwd() + '/', import.meta.url]) {
    try { return createRequire(from)('playwright') } catch {}
  }
  try {
    const g = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim()
    return createRequire(g + '/')('playwright')
  } catch {}
  console.error('Playwright not found. Run `npm i -D playwright && npx playwright install chromium`, or use an environment that has it.')
  process.exit(2)
}

const { chromium } = await loadPlaywright()
let browser
try {
  browser = await chromium.launch()
} catch (e) {
  console.error(`Chromium didn't start (${e.message.split('\n')[0]}). Run \`npx playwright install chromium\` once.`)
  process.exit(2)
}
mkdirSync(out, { recursive: true })
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'section'
const url = pathToFileURL(file).href
const written = []
const html = readFileSync(file, 'utf8')
// The crops go to the critic, so they lose the labels: the grey boxes have to show the carrier on their own.
const bare = html + '\n<style>[data-section]::before, [data-section]::after { content: none !important; display: none !important; }</style>\n'
const open = async (width, height, body) => {
  const context = await browser.newContext({ viewport: { width, height }, javaScriptEnabled: false })
  await context.route('**/*', (r) => (r.request().url() === url ? r.fulfill({ status: 200, contentType: 'text/html', body }) : r.abort()))
  const page = await context.newPage()
  await page.goto(url, { waitUntil: 'load' })
  return { context, page }
}
for (const [name, width, height] of [['desktop', 1440, 900], ['phone', 390, 844]]) {
  const labeled = await open(width, height, html)
  const full = join(out, `${name}.png`)
  await labeled.page.screenshot({ path: full, fullPage: true })
  written.push(full)
  await labeled.context.close()
  const { context, page } = await open(width, height, bare)
  const sections = await page.$$('[data-section]')
  for (const [i, el] of sections.entries()) {
    const label = (await el.getAttribute('data-section')) ?? ''
    const p = join(out, `${name}-${String(i + 1).padStart(2, '0')}-${slug(label)}.png`)
    await el.screenshot({ path: p })
    written.push(p)
  }
  await context.close()
}
await browser.close()
console.log(`${written.length} screenshots in ${relative(process.cwd(), out) || '.'}`)
