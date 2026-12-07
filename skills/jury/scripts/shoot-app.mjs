#!/usr/bin/env node
// Shoots a native app the way the app rubric judges it: every screen in light and dark, at the default text
// size and the largest one, and on Android with animations removed. Runs on the iOS Simulator (xcrun simctl)
// or an Android emulator or device (adb), sets each condition, relaunches the app or opens each deep link,
// takes the screenshot, and puts every setting back the way it found it.
// Usage: node shoot-app.mjs --ios <bundle id> [--device <udid|name>] [--screens screens.json] [--out dir] [--wait ms] [--plan]
//        node shoot-app.mjs --android <package> [--serial <id>] [--screens screens.json] [--out dir] [--wait ms] [--plan]
// screens.json: [{ "name": "home" }, { "name": "detail", "url": "myapp://item/42" }] (no url: the launch screen).
// --plan prints the commands without running anything. Needs Xcode or the Android platform tools; says which
// is missing and stops.

import { execFileSync } from 'node:child_process'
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

// The command list for one run: [cmd, args, { out?, capture? }]. Pure, so --plan and the tests can read it.
export function plan({ platform, id, device, serial, screens, out }) {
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
  const usage = 'Usage: node shoot-app.mjs --ios <bundle id> | --android <package> [--device x | --serial x] [--screens screens.json] [--out dir] [--wait ms] [--plan]'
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
  const out = resolve(opt('--out') ?? join('.jury', `app-${id}`))
  const wait = Number(opt('--wait') ?? 2500)
  const cmds = plan({ platform, id, device, serial, screens, out })

  if (argv.includes('--plan')) {
    for (const [cmd, args, o] of cmds) console.log(cmd === 'wait' ? `# wait ${wait} ms` : `${cmd} ${args.map((a) => (/[\s'"]/.test(a) ? JSON.stringify(a) : a)).join(' ')}${o.capture ? ` > ${o.capture}` : ''}`)
    process.exit(0)
  }

  if (platform === 'ios') need('xcrun', ['simctl', 'help'], 'Install Xcode and boot a Simulator (open -a Simulator), or pass --device.')
  else need('adb', ['version'], 'Install the Android platform tools and start an emulator or connect a device.')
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
  try {
    for (const [cmd, args, o] of cmds) {
      if (cmd === 'wait') { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, wait); continue }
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
    for (const [cmd, args] of restore) { try { execFileSync(cmd, args, { stdio: 'ignore' }) } catch {} }
  }
  const report = { platform, id, at: new Date().toISOString(), passes: passes(platform).map((p) => p.name), shots, failed }
  writeFileSync(join(out, 'shots.json'), JSON.stringify(report, null, 2))
  console.log(`${shots.length} screenshots in ${out}${failed.length ? `, ${failed.length} commands failed (see shots.json)` : ''}`)
  if (platform === 'ios') console.log('Reduce Motion: turn it on in the Simulator (Settings > Accessibility > Motion) and walk the signature moment by hand; simctl has no switch for it.')
  process.exit(failed.length && !shots.length ? 1 : 0)
}
