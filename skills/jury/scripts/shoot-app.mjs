#!/usr/bin/env node
// Shoots a native app the way the app rubric judges it: every screen in light and dark, at the default text
// size and the largest one, and on Android with animations removed. Runs on the iOS Simulator (xcrun simctl)
// or an Android emulator or device (adb), sets each condition, relaunches the app or opens each deep link,
// takes the screenshot, and puts every setting back the way it found it.
// Usage: node shoot-app.mjs --ios <bundle id> [--device <udid|name>] [--screens screens.json] [--out dir] [--wait ms] [--plan]
//        node shoot-app.mjs --android <package> [--serial <id>] [--screens screens.json] [--out dir] [--wait ms] [--plan]
// screens.json: [{ "name": "home" }, { "name": "detail", "url": "myapp://item/42" }] (no url: the launch screen).
// --motion records each screen's first seconds from launch (light mode) and turns the recording into a strip of
// timed frames (strip-video.mjs, FFmpeg), like the motion strips for websites.
// --flows flows.json scripts taps through a flow, shoots each step and records the whole flow as a strip:
//   [{ "name": "checkout", "start": "myapp://cart", "steps": [{ "tap": [195, 700] }, { "swipe": [350, 400, 40, 400] },
//     { "text": "Ada" }, { "back": true }, { "url": "myapp://done" }, { "wait": 1500 }] }]
//   Coordinates are points on iOS and pixels on Android. iOS taps, swipes and typing need idb (fbidb.io); simctl
//   has none. "back" is Android only. Each step may add "wait" (ms after it, default 800) and "shot": false.
// --plan prints the commands without running anything. Needs Xcode or the Android platform tools; says which
// is missing and stops. Flows and motion on a real device are untested from the cloud: check them on a Mac.

import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ID = /^[A-Za-z][A-Za-z0-9_-]*(\.[A-Za-z0-9_-]+)+$/
// Deep links go through the device's shell on Android, so no quotes, backticks, $, ;, |, <, >, or backslashes.
const URL_RE = /^[A-Za-z][A-Za-z0-9+.-]*:\/\/[^\s'"`$;|<>\\]*$/
const NAME = /^[a-z0-9][a-z0-9-]{0,40}$/

export const TEXT = { ios: { default: 'large', largest: 'accessibility-extra-extra-extra-large' }, android: { default: '1.0', largest: '2.0' } }

// The conditions each platform is shot in. iOS has no simctl switch for Reduce Motion, so that pass is manual
// (see references/app-rubric.md).
export function passes(platform) {
  const list = [
    { name: 'light', appearance: 'light', text: 'default' },
    { name: 'dark', appearance: 'dark', text: 'default' },
    { name: 'light-largest', appearance: 'light', text: 'largest' },
    { name: 'dark-largest', appearance: 'dark', text: 'largest' },
  ]
  if (platform === 'android') list.push({ name: 'light-no-animations', appearance: 'light', text: 'default', animations: false })
  return list
}

export function parseScreens(text) {
  const screens = JSON.parse(text)
  if (!Array.isArray(screens) || !screens.length) throw new Error('screens.json must be a non-empty array')
  for (const s of screens) {
    if (!s || typeof s.name !== 'string' || !NAME.test(s.name)) throw new Error(`screen name "${s?.name}" must be lowercase letters, digits and hyphens`)
    if (s.url !== undefined && (typeof s.url !== 'string' || !URL_RE.test(s.url))) throw new Error(`screen "${s.name}": url must be a deep link like myapp://path, with no quotes, spaces or shell characters`)
  }
  return screens
}

const TEXT_RE = /^[A-Za-z0-9 @._-]{1,80}$/
const coord = (v, n) => Array.isArray(v) && v.length === n && v.every((x) => Number.isInteger(x) && x >= 0 && x <= 5000)
const ACTIONS = ['tap', 'swipe', 'text', 'back', 'url', 'wait']

export function parseFlows(text, platform) {
  const flows = JSON.parse(text)
  if (!Array.isArray(flows) || !flows.length) throw new Error('flows.json must be a non-empty array')
  for (const f of flows) {
    if (!f || typeof f.name !== 'string' || !NAME.test(f.name)) throw new Error(`flow name "${f?.name}" must be lowercase letters, digits and hyphens`)
    if (f.start !== undefined && (typeof f.start !== 'string' || !URL_RE.test(f.start))) throw new Error(`flow "${f.name}": start must be a deep link like myapp://path`)
    if (!Array.isArray(f.steps) || !f.steps.length || f.steps.length > 30) throw new Error(`flow "${f.name}": steps must be a list of 1 to 30 steps`)
    f.steps.forEach((st, i) => {
      const at = `flow "${f.name}" step ${i + 1}`
      const acts = ACTIONS.filter((a) => st && st[a] !== undefined && !(a === 'wait' && Object.keys(st).some((k) => k !== 'wait' && k !== 'shot' && ACTIONS.includes(k))))
      if (acts.length !== 1) throw new Error(`${at}: give exactly one of tap, swipe, text, back, url, or wait`)
      const a = acts[0]
      if (a === 'tap' && !coord(st.tap, 2)) throw new Error(`${at}: tap is [x, y], whole numbers from 0 to 5000`)
      if (a === 'swipe' && !coord(st.swipe, 4)) throw new Error(`${at}: swipe is [x1, y1, x2, y2]`)
      if (a === 'text' && (typeof st.text !== 'string' || !TEXT_RE.test(st.text))) throw new Error(`${at}: text may hold letters, digits, spaces and @ . _ - (up to 80)`)
      if (a === 'back' && platform === 'ios') throw new Error(`${at}: iOS has no back button; swipe from the left edge instead, e.g. { "swipe": [2, 400, 300, 400] }`)
      if (a === 'url' && (typeof st.url !== 'string' || !URL_RE.test(st.url))) throw new Error(`${at}: url must be a deep link`)
      if (st.wait !== undefined && !(Number.isInteger(st.wait) && st.wait >= 0 && st.wait <= 10000)) throw new Error(`${at}: wait is ms from 0 to 10000`)
      if (st.shot !== undefined && typeof st.shot !== 'boolean') throw new Error(`${at}: shot is true or false`)
    })
    if (f.record !== undefined && typeof f.record !== 'boolean') throw new Error(`flow "${f.name}": record is true or false`)
  }
  return flows
}

// The command list for one run: [cmd, args, { out?, capture? }]. Pure, so --plan and the tests can read it.
export function plan({ platform, id, device, serial, screens, out, motion = false, motionMs = 4000, flows = [] }) {
  const cmds = []
  const add = (cmd, args, opts = {}) => cmds.push([cmd, args, opts])
  if (platform === 'ios') {
    const dev = device ?? 'booted'
    const sim = (...a) => add('xcrun', ['simctl', ...a])
    sim('status_bar', dev, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100', '--cellularBars', '4', '--wifiBars', '3')
    for (const p of passes('ios')) {
      sim('ui', dev, 'appearance', p.appearance)
      sim('ui', dev, 'content_size', TEXT.ios[p.text])
      for (const s of screens) {
        sim('terminate', dev, id)
        cmds[cmds.length - 1][2].mayFail = true
        sim('launch', dev, id)
        if (s.url) sim('openurl', dev, s.url)
        add('wait', [])
        sim('io', dev, 'screenshot', join(out, `ios-${s.name}-${p.name}.png`))
        cmds[cmds.length - 1][2].shot = { screen: s.name, pass: p.name }
      }
    }
    // Motion and flows run in light mode at the default text size.
    if (motion || flows.length) { sim('ui', dev, 'appearance', 'light'); sim('ui', dev, 'content_size', TEXT.ios.default) }
    const record = (base) => add('record-start', ['xcrun', 'simctl', 'io', dev, 'recordVideo', '--codec=h264', '--force', `${base}.mp4`], { file: `${base}.mp4` })
    const stop = (base, label) => { add('record-stop', []); add('strip', [`${base}.mp4`, `${base}.png`], { label }) }
    if (motion) for (const s of screens) {
      const base = join(out, `ios-${s.name}-motion`)
      sim('terminate', dev, id); cmds[cmds.length - 1][2].mayFail = true
      record(base); add('wait', [1000])
      sim('launch', dev, id); if (s.url) sim('openurl', dev, s.url)
      add('wait', [motionMs]); stop(base, { screen: s.name, motion: true })
    }
    const idb = (...a) => add('idb', ['ui', ...a, ...(device ? ['--udid', device] : [])])
    for (const f of flows) {
      const base = join(out, `ios-flow-${f.name}-motion`)
      const rec = f.record !== false
      sim('terminate', dev, id); cmds[cmds.length - 1][2].mayFail = true
      if (rec) { record(base); add('wait', [1000]) }
      sim('launch', dev, id); if (f.start) sim('openurl', dev, f.start)
      add('wait', [])
      f.steps.forEach((st, i) => {
        if (st.tap) idb('tap', String(st.tap[0]), String(st.tap[1]))
        else if (st.swipe) idb('swipe', ...st.swipe.map(String))
        else if (st.text) idb('text', st.text)
        else if (st.url) sim('openurl', dev, st.url)
        add('wait', [st.wait ?? (st.tap || st.swipe || st.text || st.url ? 800 : 0)])
        if (st.shot !== false) {
          sim('io', dev, 'screenshot', join(out, `ios-flow-${f.name}-${String(i + 1).padStart(2, '0')}.png`))
          cmds[cmds.length - 1][2].shot = { flow: f.name, step: i + 1 }
        }
      })
      if (rec) stop(base, { flow: f.name, motion: true })
    }
    // Restore: the person's own appearance and text size are read before the run (see restoreIos).
    sim('status_bar', dev, 'clear')
  } else {
    const adb = (...a) => add('adb', [...(serial ? ['-s', serial] : []), ...a])
    adb('shell', 'settings', 'put', 'global', 'sysui_demo_allowed', '1')
    adb('shell', 'am', 'broadcast', '-a', 'com.android.systemui.demo', '-e', 'command', 'enter')
    adb('shell', 'am', 'broadcast', '-a', 'com.android.systemui.demo', '-e', 'command', 'clock', '-e', 'hhmm', '0941')
    for (const p of passes('android')) {
      adb('shell', 'cmd', 'uimode', 'night', p.appearance === 'dark' ? 'yes' : 'no')
      adb('shell', 'settings', 'put', 'system', 'font_scale', TEXT.android[p.text])
      for (const k of ['animator_duration_scale', 'transition_animation_scale', 'window_animation_scale']) {
        adb('shell', 'settings', 'put', 'global', k, p.animations === false ? '0' : '1')
      }
      for (const s of screens) {
        adb('shell', 'am', 'force-stop', id)
        if (s.url) adb('shell', 'am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', `'${s.url}'`, id)
        else adb('shell', 'monkey', '-p', id, '-c', 'android.intent.category.LAUNCHER', '1')
        add('wait', [])
        adb('exec-out', 'screencap', '-p')
        cmds[cmds.length - 1][2].capture = join(out, `android-${s.name}-${p.name}.png`)
        cmds[cmds.length - 1][2].shot = { screen: s.name, pass: p.name }
      }
    }
    if (motion || flows.length) {
      adb('shell', 'cmd', 'uimode', 'night', 'no')
      adb('shell', 'settings', 'put', 'system', 'font_scale', TEXT.android.default)
      for (const k of ['animator_duration_scale', 'transition_animation_scale', 'window_animation_scale']) adb('shell', 'settings', 'put', 'global', k, '1')
    }
    const launch = (url) => {
      if (url) adb('shell', 'am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', `'${url}'`, id)
      else adb('shell', 'monkey', '-p', id, '-c', 'android.intent.category.LAUNCHER', '1')
    }
    const remote = '/sdcard/showpiece-recording.mp4'
    const record = () => add('record-start', ['adb', ...(serial ? ['-s', serial] : []), 'shell', 'screenrecord', '--time-limit', '180', remote], {})
    const stop = (base, label) => {
      adb('shell', 'pkill', '-INT', 'screenrecord'); cmds[cmds.length - 1][2].mayFail = true
      add('record-stop', []); add('wait', [1500])
      adb('pull', remote, `${base}.mp4`)
      adb('shell', 'rm', '-f', remote); cmds[cmds.length - 1][2].mayFail = true
      add('strip', [`${base}.mp4`, `${base}.png`], { label })
    }
    if (motion) for (const s of screens) {
      const base = join(out, `android-${s.name}-motion`)
      adb('shell', 'am', 'force-stop', id)
      record(); add('wait', [1000])
      launch(s.url)
      add('wait', [motionMs]); stop(base, { screen: s.name, motion: true })
    }
    for (const f of flows) {
      const base = join(out, `android-flow-${f.name}-motion`)
      const rec = f.record !== false
      adb('shell', 'am', 'force-stop', id)
      if (rec) { record(); add('wait', [1000]) }
      launch(f.start)
      add('wait', [])
      f.steps.forEach((st, i) => {
        if (st.tap) adb('shell', 'input', 'tap', String(st.tap[0]), String(st.tap[1]))
        else if (st.swipe) adb('shell', 'input', 'swipe', ...st.swipe.map(String), '300')
        else if (st.text) adb('shell', 'input', 'text', st.text.replace(/ /g, '%s'))
        else if (st.back) adb('shell', 'input', 'keyevent', '4')
        else if (st.url) adb('shell', 'am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', `'${st.url}'`, id)
        add('wait', [st.wait ?? (st.tap || st.swipe || st.text || st.back || st.url ? 800 : 0)])
        if (st.shot !== false) {
          adb('exec-out', 'screencap', '-p')
          cmds[cmds.length - 1][2].capture = join(out, `android-flow-${f.name}-${String(i + 1).padStart(2, '0')}.png`)
          cmds[cmds.length - 1][2].shot = { flow: f.name, step: i + 1 }
        }
      })
      if (rec) stop(base, { flow: f.name, motion: true })
    }
    adb('shell', 'am', 'broadcast', '-a', 'com.android.systemui.demo', '-e', 'command', 'exit')
  }
  return cmds
}

function need(cmd, args, hint) {
  try { execFileSync(cmd, args, { stdio: 'ignore' }) } catch {
    console.error(`${cmd} not found or not working. ${hint}`)
    process.exit(2)
  }
}

function read(cmd, args) {
  try { return execFileSync(cmd, args, { encoding: 'utf8' }).trim() } catch { return null }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const argv = process.argv.slice(2)
  const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined }
  const ios = opt('--ios'), android = opt('--android')
  const usage = 'Usage: node shoot-app.mjs --ios <bundle id> | --android <package> [--device x | --serial x] [--screens screens.json] [--motion] [--flows flows.json] [--out dir] [--wait ms] [--plan]'
  if (!!ios === !!android) { console.error(usage); process.exit(2) }
  const platform = ios ? 'ios' : 'android'
  const id = ios ?? android
  if (!ID.test(id)) { console.error(`"${id}" isn't a bundle id or package name`); process.exit(2) }
  const device = opt('--device'), serial = opt('--serial')
  for (const v of [device, serial]) if (v !== undefined && !/^[A-Za-z0-9 ._:()-]+$/.test(v)) { console.error(`bad device "${v}"`); process.exit(2) }
  let screens = [{ name: 'launch' }]
  const sf = opt('--screens')
  if (sf) {
    try { screens = parseScreens(readFileSync(sf, 'utf8')) } catch (e) { console.error(`${sf}: ${e.message}`); process.exit(2) }
  }
  let flows = []
  const ff = opt('--flows')
  if (ff) {
    try { flows = parseFlows(readFileSync(ff, 'utf8'), platform) } catch (e) { console.error(`${ff}: ${e.message}`); process.exit(2) }
  }
  const motion = argv.includes('--motion')
  const out = resolve(opt('--out') ?? join('.jury', `app-${id}`))
  const wait = Number(opt('--wait') ?? 2500)
  const cmds = plan({ platform, id, device, serial, screens, out, motion, flows })
  const quote = (args) => args.map((a) => (/[\s'"]/.test(a) ? JSON.stringify(a) : a)).join(' ')

  if (argv.includes('--plan')) {
    for (const [cmd, args, o] of cmds) {
      if (cmd === 'wait') console.log(`# wait ${args[0] ?? wait} ms`)
      else if (cmd === 'record-start') console.log(`${quote(args)} &   # recording`)
      else if (cmd === 'record-stop') console.log('# stop the recording (SIGINT)')
      else if (cmd === 'strip') console.log(`node strip-video.mjs ${args[0]} --out ${args[1]}`)
      else console.log(`${cmd} ${quote(args)}${o.capture ? ` > ${o.capture}` : ''}`)
    }
    process.exit(0)
  }

  if (platform === 'ios') need('xcrun', ['simctl', 'help'], 'Install Xcode and boot a Simulator (open -a Simulator), or pass --device.')
  else need('adb', ['version'], 'Install the Android platform tools and start an emulator or connect a device.')
  if (cmds.some(([c]) => c === 'idb')) need('idb', ['--help'], 'Flows on iOS tap through idb: brew install facebook/fb/idb-companion, then pip3 install fb-idb (fbidb.io).')
  if (cmds.some(([c]) => c === 'strip') && !(() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true } catch { return false } })()) {
    console.error('FFmpeg not found: recordings are kept as .mp4, without strips (brew install ffmpeg).')
  }
  mkdirSync(out, { recursive: true })

  // What to put back afterwards.
  const restore = []
  if (platform === 'ios') {
    const dev = device ?? 'booted'
    const appearance = read('xcrun', ['simctl', 'ui', dev, 'appearance'])
    const size = read('xcrun', ['simctl', 'ui', dev, 'content_size'])
    if (appearance) restore.push(['xcrun', ['simctl', 'ui', dev, 'appearance', appearance]])
    if (size) restore.push(['xcrun', ['simctl', 'ui', dev, 'content_size', size]])
  } else {
    const s = serial ? ['-s', serial] : []
    const get = (ns, k) => read('adb', [...s, 'shell', 'settings', 'get', ns, k])
    const font = get('system', 'font_scale')
    restore.push(['adb', [...s, 'shell', 'settings', 'put', 'system', 'font_scale', font && font !== 'null' ? font : '1.0']])
    for (const k of ['animator_duration_scale', 'transition_animation_scale', 'window_animation_scale']) {
      const v = get('global', k)
      restore.push(['adb', [...s, 'shell', 'settings', 'put', 'global', k, v && v !== 'null' ? v : '1']])
    }
    const night = read('adb', [...s, 'shell', 'cmd', 'uimode', 'night'])
    const mode = night?.match(/:\s*(yes|no|auto)/)?.[1]
    if (mode) restore.push(['adb', [...s, 'shell', 'cmd', 'uimode', 'night', mode]])
  }

  const shots = []
  const failed = []
  const strips = []
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  let recorder = null
  try {
    for (const [cmd, args, o] of cmds) {
      if (cmd === 'wait') { await sleep(args[0] ?? wait); continue }
      if (cmd === 'record-start') {
        recorder = spawn(args[0], args.slice(1), { stdio: 'ignore' })
        recorder.on('error', (e) => failed.push({ command: quote(args), error: e.message }))
        continue
      }
      if (cmd === 'record-stop') {
        // simctl recordVideo writes the file when it gets SIGINT; adb's screenrecord was stopped on the device.
        if (recorder && recorder.exitCode === null) {
          const done = new Promise((r) => recorder.once('exit', r))
          recorder.kill('SIGINT')
          await Promise.race([done, sleep(10000)])
        }
        recorder = null
        continue
      }
      if (cmd === 'strip') {
        try {
          const { strip } = await import('./strip-video.mjs')
          const r = strip(args[0], { out: args[1] })
          strips.push({ ...o.label, file: r.png, video: args[0], times: r.times, changes: r.changes })
        } catch (e) { failed.push({ command: `strip ${args[0]}`, error: e.message }) }
        continue
      }
      try {
        if (o.capture) writeFileSync(o.capture, execFileSync(cmd, args, { maxBuffer: 64 * 1024 * 1024 }))
        else execFileSync(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] })
        if (o.shot) shots.push({ ...o.shot, file: o.capture ?? args.at(-1) })
      } catch (e) {
        if (o.mayFail) continue
        failed.push({ command: `${cmd} ${args.join(' ')}`, error: String(e.stderr ?? e.message).trim().slice(0, 300) })
        if (o.shot) console.error(`fail  ${o.shot.screen} ${o.shot.pass}: ${failed.at(-1).error}`)
      }
    }
  } finally {
    if (recorder && recorder.exitCode === null) recorder.kill('SIGINT')
    for (const [cmd, args] of restore) { try { execFileSync(cmd, args, { stdio: 'ignore' }) } catch {} }
  }
  const report = { platform, id, at: new Date().toISOString(), passes: passes(platform).map((p) => p.name), shots, strips, failed }
  writeFileSync(join(out, 'shots.json'), JSON.stringify(report, null, 2))
  console.log(`${shots.length} screenshots${strips.length ? ` and ${strips.length} motion strips` : ''} in ${out}${failed.length ? `, ${failed.length} commands failed (see shots.json)` : ''}`)
  if (platform === 'ios') console.log('Reduce Motion: turn it on in the Simulator (Settings > Accessibility > Motion) and walk the signature moment by hand; simctl has no switch for it.')
  process.exit(failed.length && !shots.length ? 1 : 0)
}
