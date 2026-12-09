// Runs the start-screen detector in a real page when Playwright can be found; CI skips it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gateScan, gatePending, wallScan } from '../gate.mjs'
import { serve } from '../serve.mjs'

const here = dirname(fileURLToPath(import.meta.url))
let playwright = null
try { playwright = createRequire(join(process.cwd(), 'noop.js')).resolve('playwright') } catch {}
const skip = playwright ? false : 'Playwright is not installed here'

const page200 = '<main style="height:200vh"><h1>Page</h1></main>'
const over = (inner) => `<body style="margin:0">${page200}<div style="position:fixed;inset:0;background:#111;color:#fff">${inner}</div></body>`
const flat = (inner) => `<body style="margin:0;height:100vh;overflow:hidden">${inner}</body>`

test('finds the one start control and leaves everything a person must answer alone', { skip, timeout: 60000 }, async () => {
  const { launch } = await import('../browser.mjs')
  const browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const cases = [
    [over('<button>ENTER</button>'), 'enter'],
    [over('<button>Start</button>'), 'start'],
    [over('<a href="#">Click to begin</a>'), 'click to begin'],
    [over('<button>Enter the experience →</button>'), 'enter the experience'],
    [over('<button aria-label="Continue to main menu"></button>'.replace('></', ' style="width:60px;height:60px"></')), 'continue to main menu'],
    [over('<button aria-label="Skip intro sequence">SKIP</button>'), 'skip'],
    [over('<div style="cursor:pointer;display:inline-block">Explore</div>'), 'explore'],
    [over('<button>Enter with sound</button><button>Enter without sound</button>'), 'enter without sound'],
    [over('<button>Sound on</button><button>Sound off</button>'), 'sound off'],
    [over('<p>Hold to explore</p>'), 'hold to explore'],
    [over('<p>Click anywhere to begin</p>'), 'click anywhere to begin'],
    [flat('<canvas style="width:100vw;height:100vh"></canvas><button style="position:absolute;top:50%;left:50%">Start</button>'), 'start'],
    // Not gated: an ordinary page keeps its links and buttons.
    [`<body style="margin:0">${page200}<button>Start</button><a href="/work/">Explore</a></body>`, null],
    // A fixed wrapper that holds the whole page is not a start screen.
    [`<body style="margin:0;height:300vh"><div style="position:fixed;inset:0"><h1>Studio</h1><p>${'Long page copy. '.repeat(60)}</p><button>Explore</button></div></body>`, null],
    // A start screen nested deep inside the page's markup still counts.
    [`<body style="margin:0">${page200}<div><div><div><div><div style="position:fixed;inset:0;background:#111"><button>START</button></div></div></div></div></div></body>`, 'start'],
    // Scrolling switched off while the start screen is up.
    [`<body style="margin:0;overflow:hidden">${page200}<button style="position:absolute;top:40vh;left:45vw">Start</button></body>`, 'start'],
    // One screen, no overlay: only the plainest wording, and never a link to another page.
    [flat('<button>Explore</button><button>Play</button>'), null],
    [flat('<a href="/start/">Start</a>'), null],
    // A person's to answer.
    [over('<form><input type="email"><button>Enter</button></form>'), null],
    [over('<form><button type="submit">Continue</button></form>'), null],
    [over('<p>Are you of legal age?</p><button>Yes</button><button>No</button>'), null],
    [over('<p>You must be 21+ to visit.</p><button>Enter</button>'), null],
    [over('<p>We use cookies.</p><button>Accept</button>'), null],
    [over('<button>Sign in</button>'), null],
    [over('<a href="https://example.com/">Enter</a>'), null],
    // Two different ways on: not for the script to choose.
    [over('<button>Start</button><button>Explore</button>'), null],
    // Hidden, or covered by something else.
    [over('<button style="visibility:hidden">Enter</button>'), null],
    [over('<button>Enter</button><div style="position:fixed;inset:0;background:#000"></div>'), null],
  ]
  try {
    for (const [html, want] of cases) {
      await page.setContent(html)
      const got = await page.evaluate(`(${gateScan})()`)
      assert.equal(got?.text ?? null, want, html)
    }
    await page.setContent(over('<p>Hold to explore</p>'))
    assert.equal((await page.evaluate(`(${gateScan})()`)).hold, true)
    await page.setContent(over('<p>Click anywhere to begin</p>'))
    const any = await page.evaluate(`(${gateScan})()`)
    assert.deepEqual([any.x, any.y], [640, 400])
    // Still a start screen with nothing to press yet, against an ordinary page.
    const pending = async (html) => { await page.setContent(html); return page.evaluate(`(${gatePending})()`) }
    assert.equal(await pending(over('<p>Preparing the experience</p>')), true)
    assert.equal(await pending(flat('<canvas style="width:100vw;height:100vh"></canvas>')), true)
    assert.equal(await pending(`<body style="margin:0">${page200}<header style="position:fixed;top:0;left:0;right:0;height:60px">Menu</header></body>`), false)
    assert.equal(await pending(`<body style="margin:0">${page200}<div style="position:fixed;inset:0;pointer-events:none">grain</div></body>`), false)
    // An age gate is named, never pressed.
    const wall = async (html) => { await page.setContent(html); return page.evaluate(`(${wallScan})()`) }
    assert.equal(await wall(over('<p>ARE YOU OF LEGAL AGE?</p><button>Yes</button><button>No</button>')), 'an age gate')
    assert.equal(await wall(flat('<p>Please enter your date of birth</p><button>Enter</button>')), 'an age gate')
    assert.equal(await wall(over('<button>Enter</button>')), null)
    assert.equal(await wall(`<body style="margin:0">${page200}<p>Founded 21 years ago, of legal age now.</p></body>`), null)
  } finally {
    await browser.close()
  }
})

test('shoot.mjs waits out the loader, takes the quiet way in and skips the intro', { skip, timeout: 240000 }, async () => {
  const server = await serve(join(here, 'fixtures', 'start'), 0)
  const url = `http://127.0.0.1:${server.address().port}/`
  const shoot = (out, ...more) => new Promise((ok, fail) => execFile(process.execPath, [join(here, '..', 'shoot.mjs'), url, '--out', out, '--hovers', '0', '--steps', '1', '--no-throttle', '--no-motion', ...more], { timeout: 200000 }, (e) => (e ? fail(e) : ok())))
  try {
    const out = mkdtempSync(join(tmpdir(), 'jury-start-'))
    await shoot(out)
    const r = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'))
    assert.deepEqual(r.desktop.starts.map((s) => [s.text, s.passed]), [['enter without sound', true], ['skip', true]])
    assert.ok(existsSync(join(out, 'd-00-start.png')) && existsSync(join(out, 'd-00-start2.png')), 'the start screens are kept as frames')
    assert.deepEqual(r.mobile.starts.map((s) => s.text), ['enter without sound', 'skip'])
    assert.ok(r.desktop.height > 1200, `the frames show the page behind the start screen (height ${r.desktop.height})`)
    assert.ok(!r.errors.some((e) => /loader still present|start screen still present/.test(e)), r.errors.join('\n'))
    const off = mkdtempSync(join(tmpdir(), 'jury-start-off-'))
    await shoot(off, '--no-start')
    const o = JSON.parse(readFileSync(join(off, 'report.json'), 'utf8'))
    assert.deepEqual(o.desktop.starts, [])
    assert.ok(!existsSync(join(off, 'd-00-start.png')))
  } finally {
    server.close()
  }
})
