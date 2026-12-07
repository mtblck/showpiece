// The shot-list format for capture.mjs: what a list, a shot and a step may hold, the variants each shot is
// recorded in, what redaction looks for, and the failure report. Zero dependencies and no browser, so the
// tests can run it anywhere; capture.mjs does the recording.

// One action per step. A step with no action and only `wait` is a pause.
export const ACTIONS = ['goto', 'click', 'hover', 'type', 'press', 'scroll', 'scrollTo', 'drag', 'fill', 'select',
  'waitFor', 'gone', 'waitForText', 'waitForUrl', 'idle']
// What else a step may carry, by action. `wait`, `until` and `timeout` go on any step.
const STEP_OPTIONS = {
  type: ['text', 'env', 'delay'], drag: ['dx', 'dy', 'steps'], fill: ['value', 'env'], select: ['value', 'label'],
  scrollTo: ['block'],
}
const ANY_STEP = ['wait', 'until', 'timeout']
const LIST_KEYS = ['url', 'viewport', 'scale', 'fps', 'theme', 'timeout', 'storageState', 'cookies', 'login', 'mask',
  'redact', 'showKeys', 'variants', 'shots', 'width']
const SHOT_KEYS = ['name', 'alt', 'out', 'start', 'setup', 'steps', 'crop', 'pad', 'lead', 'hold', 'width', 'variants',
  'mask', 'redact', 'theme', 'viewport']
const VARIANT_KEYS = ['name', 'theme', 'viewport', 'scale', 'isMobile']
// Keys that start with these are comments.
const isNote = (k) => k.startsWith('$') || k.startsWith('_') || k.startsWith('//')

// Named variants. Join them with a hyphen to combine: "phone-dark".
export const VARIANT_PRESETS = {
  light: { theme: 'light' },
  dark: { theme: 'dark' },
  // An iPhone 15 screen in CSS pixels. isMobile makes the page honor its viewport meta tag; touch stays off
  // so hover and the drawn cursor still work.
  phone: { viewport: { width: 393, height: 852 }, isMobile: true },
  tablet: { viewport: { width: 820, height: 1180 }, isMobile: true },
  desktop: {},
}

// What `redact` looks for in text and input values, by name. Any other string is a regular expression.
export const REDACT_PATTERNS = {
  email: String.raw`[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}`,
  token: [
    String.raw`\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{8,}`, // Stripe
    String.raw`\bsk-[A-Za-z0-9_-]{16,}`, // OpenAI, Anthropic style
    String.raw`\bgh[pousr]_[A-Za-z0-9]{20,}`, String.raw`\bgithub_pat_\w{20,}`, // GitHub
    String.raw`\bxox[abprs]-[A-Za-z0-9-]{10,}`, // Slack
    String.raw`\bAKIA[0-9A-Z]{16}\b`, // AWS access key id
    String.raw`\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}`, // JWT
    String.raw`\b[A-Fa-f0-9]{32,}\b`, // long hex: API keys, session ids
  ].join('|'),
}

const kind = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v)

function checkKeys(obj, allowed, where, errors) {
  for (const k of Object.keys(obj)) if (!allowed.includes(k) && !isNote(k)) errors.push(`${where}: unknown key "${k}"`)
}

export function checkStep(s, where, errors) {
  if (kind(s) !== 'object') return errors.push(`${where}: a step is an object, such as { "click": "button" }`)
  const actions = ACTIONS.filter((a) => a in s)
  if (actions.length > 1) errors.push(`${where}: one action a step, found ${actions.join(' and ')}`)
  if (!actions.length && !('wait' in s)) errors.push(`${where}: no action (one of ${ACTIONS.join(', ')})`)
  const a = actions[0]
  checkKeys(s, [...ACTIONS, ...ANY_STEP, ...(STEP_OPTIONS[a] ?? [])], where, errors)
  for (const k of ['click', 'hover', 'type', 'scrollTo', 'drag', 'fill', 'select', 'waitFor', 'gone', 'waitForText', 'goto', 'press', 'waitForUrl'])
    if (k in s && (typeof s[k] !== 'string' || !s[k])) errors.push(`${where}: "${k}" takes a non-empty string`)
  if ('scroll' in s && typeof s.scroll !== 'number') errors.push(`${where}: "scroll" takes a number of pixels`)
  if ('idle' in s && s.idle !== true) errors.push(`${where}: "idle" takes true`)
  for (const k of ['wait', 'timeout', 'delay', 'dx', 'dy', 'steps'])
    if (k in s && typeof s[k] !== 'number') errors.push(`${where}: "${k}" takes a number`)
  if ('until' in s && (typeof s.until !== 'string' || !s.until)) errors.push(`${where}: "until" takes a selector or "idle"`)
  if (a === 'type' && 'text' in s && 'env' in s) errors.push(`${where}: give "text" or "env", not both`)
  if (a === 'fill' && 'value' in s && 'env' in s) errors.push(`${where}: give "value" or "env", not both`)
  if ('env' in s && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(s.env)) errors.push(`${where}: "env" names an environment variable`)
  if ('block' in s && !['start', 'center', 'end', 'nearest'].includes(s.block)) errors.push(`${where}: "block" is start, center, end or nearest`)
}

function checkSteps(steps, where, errors) {
  if (steps === undefined) return
  if (kind(steps) !== 'array') return errors.push(`${where}: a list of steps`)
  steps.forEach((s, i) => checkStep(s, `${where}[${i}]`, errors))
}

function checkSelectors(v, where, errors) {
  if (v === undefined) return
  if (kind(v) !== 'array' || v.some((x) => typeof x !== 'string' || !x)) errors.push(`${where}: a list of CSS selectors`)
}

export function checkRedact(v, where, errors) {
  if (v === undefined) return
  if (kind(v) !== 'array' || v.some((x) => typeof x !== 'string' || !x)) return errors.push(`${where}: a list such as ["email", "token"]`)
  for (const r of v) {
    if (REDACT_PATTERNS[r]) continue
    try { new RegExp(r) } catch (e) { errors.push(`${where}: "${r}" is neither email, token nor a regular expression (${e.message})`) }
  }
}

function checkViewport(v, where, errors) {
  if (v === undefined) return
  if (kind(v) !== 'object' || typeof v.width !== 'number' || typeof v.height !== 'number') errors.push(`${where}: { "width": 1280, "height": 800 }`)
}

function checkVariants(v, where, errors) {
  if (v === undefined) return
  if (kind(v) !== 'array' || !v.length) return errors.push(`${where}: a list such as ["light", "dark", "phone"]`)
  const names = new Set()
  v.forEach((x, i) => {
    const w = `${where}[${i}]`
    if (typeof x === 'string') {
      for (const part of x.split('-')) if (!VARIANT_PRESETS[part]) errors.push(`${w}: "${part}" is not one of ${Object.keys(VARIANT_PRESETS).join(', ')}`)
    } else if (kind(x) === 'object') {
      checkKeys(x, VARIANT_KEYS, w, errors)
      if (typeof x.name !== 'string' || !/^[a-z0-9][a-z0-9-]*$/i.test(x.name)) errors.push(`${w}: a variant object needs a "name" (letters, digits, hyphens)`)
      if ('theme' in x && !['light', 'dark'].includes(x.theme)) errors.push(`${w}: "theme" is light or dark`)
      checkViewport(x.viewport, `${w}.viewport`, errors)
    } else errors.push(`${w}: a preset name or { "name", "theme", "viewport" }`)
    const n = typeof x === 'string' ? x : x?.name
    if (n && names.has(n)) errors.push(`${w}: "${n}" is listed twice`)
    names.add(n)
  })
}

// Every problem with a shot list, as "where: what" lines. An empty list means it's good to run.
export function validateList(list) {
  const errors = []
  if (kind(list) !== 'object') return ['the file holds a JSON object with "url" and "shots"']
  checkKeys(list, LIST_KEYS, 'list', errors)
  if (kind(list.shots) !== 'array' || !list.shots.length) errors.push('list: "shots" is a list of at least one shot')
  checkViewport(list.viewport, 'list.viewport', errors)
  if ('theme' in list && !['light', 'dark'].includes(list.theme)) errors.push('list: "theme" is light or dark')
  for (const k of ['scale', 'fps', 'timeout', 'width']) if (k in list && typeof list[k] !== 'number') errors.push(`list: "${k}" takes a number`)
  for (const k of ['storageState', 'cookies']) if (k in list && (typeof list[k] !== 'string' || !list[k])) errors.push(`list: "${k}" is a path to a JSON file`)
  if ('showKeys' in list && typeof list.showKeys !== 'boolean') errors.push('list: "showKeys" is true or false')
  checkSteps(list.login, 'list.login', errors)
  checkSelectors(list.mask, 'list.mask', errors)
  checkRedact(list.redact, 'list.redact', errors)
  checkVariants(list.variants, 'list.variants', errors)
  const names = new Set()
  ;(kind(list.shots) === 'array' ? list.shots : []).forEach((shot, i) => {
    const where = `shots[${i}]`
    if (kind(shot) !== 'object') return errors.push(`${where}: a shot is an object`)
    const w = shot.name ? `shot "${shot.name}"` : where
    checkKeys(shot, SHOT_KEYS, w, errors)
    if (typeof shot.name !== 'string' || !/^[A-Za-z0-9][\w.-]*$/.test(shot.name)) errors.push(`${w}: "name" is letters, digits, dots, hyphens and underscores`)
    else if (names.has(shot.name)) errors.push(`${w}: two shots have this name`)
    names.add(shot.name)
    checkSteps(shot.setup, `${w}.setup`, errors)
    checkSteps(shot.steps, `${w}.steps`, errors)
    checkSelectors(shot.mask, `${w}.mask`, errors)
    checkRedact(shot.redact, `${w}.redact`, errors)
    checkViewport(shot.viewport, `${w}.viewport`, errors)
    if ('theme' in shot && !['light', 'dark'].includes(shot.theme)) errors.push(`${w}: "theme" is light or dark`)
    if ('variants' in shot) {
      checkVariants(shot.variants, `${w}.variants`, errors)
    }
    if ('crop' in shot && typeof shot.crop !== 'string' && !(kind(shot.crop) === 'object' && ['x', 'y', 'width', 'height'].every((k) => typeof shot.crop[k] === 'number')))
      errors.push(`${w}: "crop" is a selector or { "x", "y", "width", "height" }`)
  })
  return errors
}

// The recordings a shot makes: one per variant, each with its own theme and window. With no variants there is
// one, named after the shot. A shot's `variants` replaces the list's.
export function expandVariants(list, shot) {
  const base = {
    theme: shot.theme ?? list.theme ?? 'light',
    viewport: shot.viewport ?? list.viewport ?? { width: 1280, height: 800 },
    scale: list.scale ?? 2,
    isMobile: false,
  }
  const variants = shot.variants ?? list.variants
  if (!variants) return [{ name: '', ...base }]
  return variants.map((v) => {
    if (typeof v === 'string') return v.split('-').reduce((acc, part) => ({ ...acc, ...VARIANT_PRESETS[part] }), { ...base, name: v })
    return { ...base, ...v }
  })
}

// Where a recording goes: the shot's `out` (or `<name>.gif`), with `-<variant>` before the extension.
export function outName(shot, variant) {
  const out = shot.out ?? `${shot.name}.gif`
  if (!variant.name) return out
  const dot = out.lastIndexOf('.')
  return dot > 0 ? `${out.slice(0, dot)}-${variant.name}${out.slice(dot)}` : `${out}-${variant.name}`
}

// The regular expressions (as source) for a shot's redaction: the list's names and patterns plus the shot's.
export function redactSources(list, shot) {
  const names = [...new Set([...(list.redact ?? []), ...(shot.redact ?? [])])]
  return names.map((r) => REDACT_PATTERNS[r] ?? r)
}

// "Mod" is Ctrl on Windows and Linux and ⌘ on a Mac (Playwright's ControlOrMeta).
export function keyCombo(press) {
  return press.split('+').map((k) => (k === 'Mod' ? 'ControlOrMeta' : k)).join('+')
}

// What the on-screen key badge says for a press, such as "Ctrl K" or "⌘ ⇧ P".
export function keyLabel(press, platform = 'linux') {
  const mac = platform === 'darwin'
  const names = {
    Control: mac ? '⌃' : 'Ctrl', Meta: mac ? '⌘' : 'Win', ControlOrMeta: mac ? '⌘' : 'Ctrl', Mod: mac ? '⌘' : 'Ctrl',
    Shift: mac ? '⇧' : 'Shift', Alt: mac ? '⌥' : 'Alt', Enter: '↵', Escape: 'Esc', Backspace: '⌫', Tab: 'Tab',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', ' ': 'Space',
  }
  return press.split('+').map((k) => names[k] ?? (k.length === 1 ? k.toUpperCase() : k)).join(' ')
}

// A step in one line for messages and the report: click "button.save".
export function describeStep(s) {
  const a = ACTIONS.find((k) => k in s)
  if (!a) return `wait ${s.wait} ms`
  if (a === 'idle') return 'wait for the network to go quiet'
  if (a === 'scroll') return `scroll ${s.scroll} px`
  if (a === 'type' && s.env) return `type $${s.env} into "${s.type}"`
  if (a === 'type') return `type "${s.text ?? ''}" into "${s.type}"`
  if (a === 'drag') return `drag "${s.drag}" by ${s.dx ?? 0}, ${s.dy ?? 0}`
  return `${a} "${s[a]}"`
}

// The failure report as Markdown: what ran, and for each failure the step, the reason and the screenshot.
export function reportMarkdown(results, { listFile, date = new Date() } = {}) {
  const failed = results.filter((r) => !r.ok)
  const lines = [`# Capture report`, '', `${listFile ? `\`${listFile}\`, ` : ''}${date.toISOString().slice(0, 16).replace('T', ' ')} UTC: ` +
    `${results.length - failed.length} of ${results.length} recordings made, ${failed.length} failed.`, '']
  if (failed.length) {
    lines.push('| Shot | Step | Reason | Screenshot |', '| --- | --- | --- | --- |')
    const cell = (t) => String(t).replace(/\|/g, '\\|').replace(/\n/g, ' ')
    for (const r of failed) lines.push(`| ${cell(r.label)} | ${cell(r.where ?? '')} | ${cell(r.reason)} | ${r.screenshot ? `[${r.screenshot}](${r.screenshot})` : 'none'} |`)
    lines.push('')
    for (const r of failed) {
      if (!r.url && !r.pageErrors?.length) continue
      lines.push(`## ${r.label}`, '')
      if (r.url) lines.push(`- Page: ${r.url}`)
      for (const e of r.pageErrors ?? []) lines.push(`- Page error: ${e}`)
      lines.push('')
    }
  }
  const ok = results.filter((r) => r.ok)
  if (ok.length) lines.push('Made:', '', ...ok.map((r) => `- ${r.out} (${r.size}, ${r.seconds} s)`), '')
  return lines.join('\n')
}
