/**
 * Words and numbers the Showpiece pages share. Everything here comes from the
 * plugin's repo (README, CHANGELOG, skills/jury/references) or from running the
 * plugin on this site: DESIGN.md and design/tokens.json next to this file were
 * written by its direct skill, and SCORECARD is its jury's run on this site.
 */
import PAGES from './pages.json'
import plugin from '../../.claude-plugin/plugin.json'

/** The plugin's own version, so the site can't fall behind it. */
export const VERSION = plugin.version
export const REPO = 'https://github.com/mtblck/showpiece'
export const KOFI = 'https://ko-fi.com/mtblck'

export const pathOf = (key) => PAGES.find((p) => p.key === key).path

export const INSTALL = `/plugin marketplace add mtblck/showpiece
/plugin install showpiece@showpiece`

const IMG = '/skills/showpiece/img'

/** A srcset with the 800 px copy beside the full size (each -800.webp sits next to its image). */
export function srcSet(src, w) {
  return w > 800 ? `${src.replace(/\.webp$/, '-800.webp')} 800w, ${src} ${w}w` : undefined
}

/**
 * The jury's run on this site. Weights are the Awwwards ones the rubric uses.
 * `line` is the critic's evidence for the number, quoted from its scorecard.
 */
export const SCORECARD = {
  date: '9 Dec 2026',
  version: '0.3.0 plus the critic changes since',
  phone: '10.0',
  criteria: [
    { key: 'design', name: 'Design', weight: 40, score: 7, line: 'Condensed display caps, mono labels and one magenta accent, with two compositions you remember: the tilted cards and the dark run band.' },
    { key: 'usability', name: 'Usability', weight: 30, score: 7.5, line: 'Fast on desktop with no loader, every hover answers with movement, and the phone layout holds at every size.' },
    { key: 'creativity', name: 'Creativity', weight: 20, score: 7, line: 'The site holds up its own jury scorecard, but the idea fades in the pages past the hero.' },
    { key: 'content', name: 'Content', weight: 10, score: 8, line: 'Three concepts scored with reasons, and plain limits in what the numbers are not.' },
  ],
  fixes: [
    'Carry the scorecard into the sections that don’t show it yet, as small echoes rather than more heroes.',
    'Add a page transition, and stop the header jumping while you scroll.',
    'Lift both hero buttons above the fold on a 390 px phone, and say on the overview that the cards turn over.',
  ],
}
/** 0.4 Design + 0.3 Usability + 0.2 Creativity + 0.1 Content, from the cards themselves. */
export const WEIGHTED = (SCORECARD.criteria.reduce((sum, c) => sum + c.score * c.weight, 0) / 100).toFixed(1)

/** The run, in the order the skills hand over to each other. */
export const RUN = [
  { step: 'Brief', skill: 'direct', text: 'One line in. Subject, audience, the job and the platforms, with every guess written down as an assumption.' },
  { step: 'Concepts', skill: 'direct', text: 'Three ideas from three territories, each drawn as a style frame and set side by side, then scored on originality, fit, feasibility on every platform, and how easily it could belong to someone else.' },
  { step: 'System', skill: 'direct', text: 'Gray-box wireframes first, then palette by role with measured contrast, type, grid, one radius rule and a motion verb, in DESIGN.md and one tokens file.' },
  { step: 'Build', skill: 'site · media', text: 'The site from that system, then the loops and social card in the same art direction. App screens are coming soon.' },
  { step: 'Score', skill: 'jury', text: 'Shot on desktop, a throttled phone, 360 px, sideways and with reduced motion, then scored by a critic that has never seen the brief.' },
]

/** The five skills. */
export const SKILLS = [
  {
    key: 'direct',
    shows: [
      { src: `${IMG}/concept-a.webp`, w: 1600, h: 1000, caption: 'The concept it picked for this site, drawn before anything was built.', alt: 'Mock of concept A: the headline Scored before it ships beside four white score cards, one turned over to its evidence.' },
    ],
    command: '/showpiece:direct a site for my bakery in Portland',
    line: 'Art-directs from a one-line brief: three concepts drawn side by side, a concept card with a signature moment for a pointer and for a thumb, a map of where the idea leads and where it only echoes, gray-box wireframes, and the system that carries it.',
    reads: 'Your brief, and whatever the project already has: copy, assets, an existing site or app.',
    writes: 'DESIGN.md and design/tokens.json, then themes for CSS, SwiftUI, Jetpack Compose and React Native from the one file.',
    checks: 'check-design.mjs: missing decisions, AA contrast in every mode, body text under 16 px, a half-designed dark mode, reflex fonts with no reason.',
    status: 'ready',
  },
  {
    key: 'site',
    shows: [
      { src: `${IMG}/site-desktop.webp`, w: 1440, h: 900, caption: 'This site’s overview at 1440 px.', alt: 'The Showpiece overview at desktop width: the headline Scored before it ships with four score cards to its right.' },
      { src: `${IMG}/site-phone.webp`, w: 390, h: 844, caption: 'And at 390 px, composed for a thumb.', alt: 'The Showpiece overview on a phone: the headline over a two by two block of score cards.', phone: true },
    ],
    command: '/showpiece:site build it',
    line: 'Builds the website for desktop and phones from DESIGN.md, then shoots it in a real browser and fixes it until another blind critic’s round stops adding, three rounds at most.',
    reads: 'DESIGN.md, the tokens and your content. Next.js by default, Astro when motion is the product, or the stack you already have.',
    writes: 'The site: pages, the signature moment and its touch version, a designed 404, social cards, sitemap and robots.',
    checks: 'audit.mjs for SEO, meta, accessibility, page weight and leftover placeholders; shoot.mjs and the critic for everything a screenshot shows. qa.mjs runs the measured checks in one command.',
    status: 'ready',
  },
  {
    key: 'media',
    wide: true,
    shows: [
      { src: `${IMG}/og.webp`, w: 1200, h: 630, caption: 'The social card it drew for this site.', alt: 'The Showpiece social card: Scored before it ships, with four white cards showing the jury’s weights.' },
      { src: `${IMG}/run.webp`, w: 1600, h: 740, caption: 'The last frame of the run loop on the overview.', alt: 'The run loop’s last frame: five stations from brief to score, ending in four score cards.' },
    ],
    command: '/showpiece:media plan the loops for the homepage',
    line: 'Records the running site from a shot list, or draws what happens out of sight as an animated scene, and renders both for the web and the stores.',
    reads: 'The site or app, a shot list, and the art direction in DESIGN.md.',
    writes: 'MP4 loops (GIF where video can’t play), social cards, and App Store and Google Play screenshots at their exact sizes.',
    checks: 'check-store.mjs: sizes, counts, alpha, preview length and audio, before you upload.',
    status: 'ready',
  },
  {
    key: 'app',
    command: '/showpiece:app build the iPhone and Android app',
    line: 'Builds screens in SwiftUI, Jetpack Compose or Expo from the same DESIGN.md, wired to the generated themes, with system navigation kept.',
    reads: 'DESIGN.md, the tokens, and your app project if there is one.',
    writes: 'Screens per stack: Dynamic Type on iOS, font scale on Android, springs from the tokens.',
    checks: 'check-app.mjs: raw colors, text that won’t scale, controls with no label.',
    status: 'soon',
  },
  {
    key: 'jury',
    wide: true,
    shows: [
      { src: `${IMG}/jury-hover.webp`, w: 1336, h: 518, caption: 'One of its hover pairs from this site: a score card at rest and under the pointer.', alt: 'Two crops side by side: a white score card reading 7, and the same card turned over to its evidence with a magenta border.' },
      { src: `${IMG}/jury-strip.webp`, w: 1600, h: 812, caption: 'Its motion strip of this site’s intro: timed frames where the screen changes most.', alt: 'A row of timed frames from the overview’s first second: the score cards rising one after another, then the marker circle drawing round It ships.' },
    ],
    command: '/showpiece:jury https://your-site.com',
    line: 'Scores any site, yours or not, on the weights award juries use, with the screenshot behind every number.',
    reads: 'A URL or a build folder. It shoots every kind of page, records the intro, the scroll and a page transition as strips of timed frames.',
    writes: 'A scorecard: the critic’s weighted score, a phone visitor score, the scores per criterion with evidence, and the fixes that would raise them most.',
    checks: 'Core Web Vitals on a throttled phone, axe, keyboard order and focus, how each link answers a pointer, overflow at 360 px.',
    status: 'ready',
  },
]

/** One token, four platforms: the accent of this very site, as tokens.mjs wrote it. */
export const ACCENT = [
  { target: 'CSS', file: 'tokens.css', code: '--color-accent: #b8105f;\n/* dark */ --color-accent: #ff6aae;' },
  { target: 'SwiftUI', file: 'Tokens.swift', code: 'static let accent = Color(light: 0xB8105F, 1, dark: 0xFF6AAE, 1)' },
  { target: 'Compose', file: 'Tokens.kt', code: 'val accent = Color(0xFFB8105F)\nprimary = Colors.accent' },
  { target: 'React Native', file: 'tokens.ts', code: "accent: '#b8105f',\n// dark: '#ff6aae'" },
]

export const SNAP = [
  { target: 'CSS', code: '--spring-snap: linear(0, 0.025, 0.086, …, 1.015, …, 1);' },
  { target: 'SwiftUI', code: '.spring(duration: 0.35, bounce: 0.2)' },
  { target: 'Compose', code: 'spring(dampingRatio = 0.8f, stiffness = 322.3f)' },
  { target: 'React Native', code: '{ mass: 1, stiffness: 322.3, damping: 28.72 }' },
]

/**
 * This site's own concepts, from DESIGN.md, each drawn as a hero mock by the media skill
 * (media/concept-*.html) at the same scale. O, F, Fe: higher is better; P (portability): lower is better.
 */
export const CONCEPTS = [
  {
    letter: 'A',
    territory: 'Judges’ score cards',
    idea: 'The site holds up its own score: one card per criterion, each turning over to the evidence behind it.',
    img: `${IMG}/concept-a.webp`,
    alt: 'Mock of concept A: the headline Scored before it ships beside four white score cards, one turned over to its evidence, with the weighted total underneath.',
    picked: true,
    why: [
      'Nobody else shows a design tool’s verdict on its own site, with the evidence a tap away.',
      'The jury is the part no other design plugin has, so the hero shows it.',
      'Cards flip on a pointer, a tap or Enter. The cost: it needs a real jury run before launch.',
      'Only works for a product that scores things. Move it to another brand and it means nothing.',
    ],
    scores: [5, 5, 4, 2],
  },
  {
    letter: 'B',
    territory: 'The spec sheet',
    idea: 'Every element carries its redline: token name, size, color role and contrast, behind a Spec switch.',
    img: `${IMG}/concept-b.webp`,
    alt: 'Mock of concept B: the same headline with dashed magenta redlines naming its type token, spacing and margin, and a column of color swatches with their contrast ratios.',
    why: [
      'Redline overlays are a familiar move on design-system sites.',
      'It shows the tokens file well, but not the scoring that sets Showpiece apart.',
      'An overlay works the same on a phone and a desktop, and costs little.',
      'Any design-system or tokens product could wear it.',
    ],
    scores: [3, 4, 4, 4],
  },
  {
    letter: 'C',
    territory: 'Brief to score',
    idea: 'One sentence, the brief, turns into concepts, a system, a site and a score as you scroll.',
    img: `${IMG}/concept-c.webp`,
    alt: 'Mock of concept C: the brief A site for Showpiece itself set huge, a five-stage rail at the left with two stages lit, and the three concept letters below it.',
    why: [
      'A page scrubbed by one sentence is rarer than an overlay.',
      'It follows the real order of the skills, from brief to score.',
      'Long scroll scrubbing is fragile on phones and has to be rebuilt for reduced motion.',
      'Any pipeline product, from CI to publishing, could tell its story this way.',
    ],
    scores: [4, 4, 3, 3],
  },
]
export const CONCEPT_KEYS = [
  { abbr: 'O', name: 'Originality' },
  { abbr: 'F', name: 'Fit' },
  { abbr: 'Fe', name: 'Feasibility' },
  { abbr: 'P', name: 'Portability' },
]

export const GENERIC =
  'A dark page with a purple-blue glow, a centered “design that wows” headline, three feature cards and a testimonial nobody gave.'

/** What the jury shoots, per page. */
export const SHOTS = [
  { k: 'Desktop', v: '1440 px, every kind of page, top to bottom' },
  { k: 'Phone', v: '390 px on a throttled mid-range phone: LCP, CLS, tap latency' },
  { k: 'Small phone', v: '360 px, for overflow and tap targets' },
  { k: 'Sideways', v: 'landscape, with the headline on the first screen' },
  { k: 'Reduced motion', v: 'nothing hidden, everything calm' },
  { k: 'Keyboard', v: 'tab order, a skip link first, focus you can see' },
  { k: 'Pointer', v: 'how every link and button answers, not only its color' },
  { k: 'Motion', v: 'the intro, a scroll and a page transition as strips of timed frames' },
  { k: 'Start screens', v: 'presses one Enter or Start control and waits out a loader, the way a visitor would' },
]

export const LIMITS = [
  'Not affiliated with Awwwards. The critic is Claude, not a jury.',
  'No jury estimate. Guessing one from the critic’s score missed the real result by 0.16 points on average over nine recent winners, and answering the average winner’s score missed by 0.10.',
  'It ranks better than it predicts. Across 54 sites from 2026, the critic scored an award winner above another site in 562 of 720 pairs, or 78%.',
  'Mobile apps are coming soon. The app skill ships as an early preview: its SwiftUI, Compose and Expo code hasn’t been built or run on a device yet.',
]

export const PROMISES = [
  ['Decides, then shows you', 'No questionnaire. It writes its guesses down as assumptions you can change.'],
  ['Nothing invented', 'No fake clients, awards, testimonials or numbers. Anything made up is a marked placeholder.'],
  ['Phones designed, not shrunk', 'The signature moment gets a touch version. It is never just removed.'],
  ['Checkers you can run', 'Zero-dependency Node scripts. They read, measure and report; they never edit your files.'],
]

export const LOOP = {
  video: `${IMG}/run.mp4`,
  poster: `${IMG}/run.webp`,
  w: 1600,
  h: 740,
  start: 7.2,
  alt: 'The run that made this site, in five stations lit left to right: the brief “a site for Showpiece itself” is typed; three concepts appear with their scores and A, judges’ score cards, is circled; the palette and type are laid down; a page is blocked out; four score cards rise with this site’s scores.',
}
