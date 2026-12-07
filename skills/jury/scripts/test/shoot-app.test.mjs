// shoot-app.mjs without a device: the command plan for each platform, and what screens.json may hold.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { plan, parseScreens, parseFlows, passes } from '../shoot-app.mjs'

const screens = [{ name: 'home' }, { name: 'detail', url: 'myapp://item/42?tab=notes&x=1' }]
const line = ([cmd, args]) => `${cmd} ${args.join(' ')}`

test('iOS: every screen in every pass, from a fresh launch, with the status bar fixed and cleared', () => {
  const cmds = plan({ platform: 'ios', id: 'com.acme.app', screens, out: '/o' }).map(line)
  assert.equal(cmds.filter((c) => c.includes(' io booted screenshot ')).length, screens.length * passes('ios').length)
  assert.ok(cmds.includes('xcrun simctl ui booted content_size accessibility-extra-extra-extra-large'))
  assert.ok(cmds.includes('xcrun simctl openurl booted myapp://item/42?tab=notes&x=1'))
  assert.ok(cmds.includes('xcrun simctl io booted screenshot /o/ios-detail-dark-largest.png'))
  assert.match(cmds[0], /status_bar booted override --time 9:41/)
  assert.equal(cmds.at(-1), 'xcrun simctl status_bar booted clear')
})

test('Android: font scale 2.0, night mode, animations off, deep links quoted for the device shell', () => {
  const cmds = plan({ platform: 'android', id: 'com.acme.app', serial: 'emulator-5554', screens, out: '/o' })
  const text = cmds.map(line)
  assert.ok(text.every((c) => c.startsWith('wait') || c.startsWith('adb -s emulator-5554 ')))
  assert.ok(text.includes('adb -s emulator-5554 shell settings put system font_scale 2.0'))
  assert.ok(text.includes('adb -s emulator-5554 shell cmd uimode night yes'))
  assert.ok(text.includes('adb -s emulator-5554 shell settings put global animator_duration_scale 0'))
  assert.ok(text.includes("adb -s emulator-5554 shell am start -W -a android.intent.action.VIEW -d 'myapp://item/42?tab=notes&x=1' com.acme.app"))
  const captures = cmds.filter(([, , o]) => o.capture).map(([, , o]) => o.capture)
  assert.equal(captures.length, screens.length * passes('android').length)
  assert.ok(captures.includes('/o/android-home-light-no-animations.png'))
  assert.match(text.at(-1), /systemui\.demo -e command exit$/)
})

test('screens.json refuses names and links that could reach a shell', () => {
  assert.deepEqual(parseScreens(JSON.stringify(screens)), screens)
  for (const bad of [[], [{ name: '../x' }], [{ name: 'a', url: "myapp://x';reboot'" }], [{ name: 'a', url: 'myapp://x $(id)' }], [{ name: 'a', url: 'javascript:alert(1)' }]]) {
    assert.throws(() => parseScreens(JSON.stringify(bad)))
  }
})

const flows = [{ name: 'signup', start: 'myapp://welcome', steps: [{ tap: [195, 700] }, { text: 'Ada Lovelace' }, { swipe: [2, 400, 300, 400], wait: 1200 }, { wait: 500, shot: false }] }]

test('--motion and --flows: a recording around each, taps through idb on iOS, a strip at the end', () => {
  const cmds = plan({ platform: 'ios', id: 'com.acme.app', device: 'ABC-123', screens, out: '/o', motion: true, flows })
  const text = cmds.map(line)
  assert.equal(cmds.filter(([c]) => c === 'record-start').length, screens.length + 1)
  assert.equal(cmds.filter(([c]) => c === 'record-stop').length, screens.length + 1)
  assert.ok(text.includes('idb ui tap 195 700 --udid ABC-123'))
  assert.ok(text.includes('idb ui text Ada Lovelace --udid ABC-123'))
  assert.ok(text.includes('strip /o/ios-flow-signup-motion.mp4 /o/ios-flow-signup-motion.png'))
  assert.ok(text.includes('xcrun simctl io ABC-123 screenshot /o/ios-flow-signup-03.png'))
  assert.ok(!text.some((c) => c.includes('ios-flow-signup-04')), 'shot: false takes no screenshot')
  // Every recording is stopped before the next starts.
  let open = 0
  for (const [c] of cmds) { if (c === 'record-start') { assert.equal(open, 0); open++ } if (c === 'record-stop') open-- }
  assert.equal(open, 0)
  assert.equal(text.at(-1), 'xcrun simctl status_bar ABC-123 clear')
})

test('Android flows use adb input, stop screenrecord on the device and pull the file', () => {
  const cmds = plan({ platform: 'android', id: 'com.acme.app', screens, out: '/o', flows: [{ ...flows[0], steps: [...flows[0].steps, { back: true }] }] })
  const text = cmds.map(line)
  assert.ok(text.includes('adb shell input text Ada%sLovelace'))
  assert.ok(text.includes('adb shell input keyevent 4'))
  assert.ok(text.includes('adb shell pkill -INT screenrecord'))
  assert.ok(text.includes('adb pull /sdcard/showpiece-recording.mp4 /o/android-flow-signup-motion.mp4'))
  assert.ok(cmds.some(([, , o]) => o.capture === '/o/android-flow-signup-05.png'))
})

test('flows.json refuses steps that could reach a shell or make no sense', () => {
  assert.equal(parseFlows(JSON.stringify(flows), 'ios').length, 1)
  const bad = [
    [{ name: 'a', steps: [] }],
    [{ name: 'a', steps: [{ tap: [1, 2], swipe: [1, 2, 3, 4] }] }],
    [{ name: 'a', steps: [{ tap: [1.5, 2] }] }],
    [{ name: 'a', steps: [{ text: 'x; reboot' }] }],
    [{ name: 'a', steps: [{ text: '$(id)' }] }],
    [{ name: 'a', steps: [{ url: "myapp://x';reboot'" }] }],
    [{ name: 'a', start: 'javascript:alert(1)', steps: [{ wait: 10 }] }],
    [{ name: 'a', steps: [{ wait: 99999 }] }],
  ]
  for (const b of bad) assert.throws(() => parseFlows(JSON.stringify(b), 'android'), undefined, JSON.stringify(b))
  assert.throws(() => parseFlows(JSON.stringify([{ name: 'a', steps: [{ back: true }] }]), 'ios'), /no back button/)
  assert.equal(parseFlows(JSON.stringify([{ name: 'a', steps: [{ back: true }] }]), 'android').length, 1)
})
