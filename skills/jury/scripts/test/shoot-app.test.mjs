// shoot-app.mjs without a device: the command plan for each platform, and what screens.json may hold.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { plan, parseScreens, passes } from '../shoot-app.mjs'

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
