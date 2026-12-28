import { AlsoBy, CommandPanel, PageLinks, ThemeToggle, blurAfterPointer, useDismissableDetails, useTheme } from 'site-kit'
import PAGES from './pages.json'
import { KOFI, REPO, VERSION, pathOf } from './data.js'

/**
 * The mark: a judge's paddle held up, its score circled in magenta marker.
 * The paddle takes the text color; the circle is always the accent.
 */
export function Mark({ size = 26 }) {
  return (
    <svg className="sp-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <g transform="rotate(-8 16 16)">
        <rect x="7" y="1.5" width="18" height="21" rx="3" fill="currentColor" />
        <rect x="14.5" y="21" width="3" height="10" rx="1.5" fill="currentColor" />
        <circle cx="16" cy="12" r="5.2" fill="none" stroke="var(--color-accent)" strokeWidth="2.4" />
      </g>
    </svg>
  )
}

/** A command or prompt with a Copy button. */
export const Cmd = (props) => <CommandPanel {...props} className="sp-cmd" buttonClass="sp-btn sp-btn-small" srClass="sp-sr" />

/** The phone and tablet menu. */
function MobileMenu({ current }) {
  const ref = useDismissableDetails()
  return (
    <details ref={ref} className="sp-menu">
      {/* A tap or click leaves no focus ring behind; Enter and Space keep focus where it is. */}
      <summary onClick={blurAfterPointer}>
        <span className="sp-burger" aria-hidden="true">
          <i />
          <i />
        </span>
        Menu
      </summary>
      <nav aria-label="Showpiece" className="sp-menu-panel">
        <PageLinks pages={PAGES} current={current} />
        <a className="sp-menu-extra" href={`${pathOf('home')}#install`}>
          Install
        </a>
        <a className="sp-menu-extra" href={REPO}>
          GitHub <span aria-hidden="true">↗</span>
        </a>
      </nav>
    </details>
  )
}

function Header({ current, theme, onToggleTheme }) {
  return (
    <header className="sp-header">
      <div className="sp-wrap sp-bar">
        <a className="sp-brand" href={pathOf('home')} aria-label="Showpiece, overview">
          <Mark />
          <span>Showpiece</span>
        </a>
        <nav aria-label="Showpiece" className="sp-nav">
          <PageLinks pages={PAGES} current={current} />
        </nav>
        <a className="sp-gh" href={REPO}>
          GitHub <span aria-hidden="true">↗</span>
        </a>
        <a className="sp-btn sp-install" href={`${pathOf('home')}#install`}>
          <span>Install</span>
        </a>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} className="sp-theme" />
        <MobileMenu current={current} />
      </div>
    </header>
  )
}

function Footer() {
  return (
    <footer className="sp-footer">
      <div className="sp-wrap sp-footer-grid">
        <div className="sp-footer-about">
          <p className="sp-footer-name">
            <Mark size={34} />
            Showpiece {VERSION}
          </p>
          <p>
            Design direction, build and scoring for websites, with apps coming soon. A free Claude Code plugin, MIT licensed; the
            name and mark are not.
          </p>
          <p>This site was directed, built and scored with it.</p>
        </div>
        <nav aria-label="Pages" className="sp-footer-col">
          <h2>Pages</h2>
          <PageLinks pages={PAGES} />
        </nav>
        <nav aria-label="Project" className="sp-footer-col">
          <h2>Project</h2>
          <ul>
            <li>
              <a href={REPO}>Source on GitHub</a>
            </li>
            <li>
              <a href={`${REPO}/issues`}>Report an issue</a>
            </li>
            <li>
              <a href={`${REPO}/blob/main/LICENSE`}>License (MIT)</a>
            </li>
            <li>
              <a href={KOFI}>Buy me a coffee on Ko-fi</a>
            </li>
            <li>
              <a href="/privacy">Privacy</a>
            </li>
            <li>
              <a href={`${pathOf('home')}#install`}>Install</a>
            </li>
          </ul>
        </nav>
      </div>
      <div className="sp-wrap sp-footer-base">
        <p>
          Made by Matt Black: <a href="/">see more of my work</a>.
        </p>
        <p>
          <AlsoBy slug="showpiece" />
        </p>
      </div>
    </footer>
  )
}

/** Every Showpiece page: skip link, sticky header, the page, footer. */
export function Shell({ current, children }) {
  const [theme, toggleTheme] = useTheme()
  return (
    <div className="sp">
      <a href="#main" className="sp-skip">
        Skip to the content
      </a>
      <Header current={current} theme={theme} onToggleTheme={toggleTheme} />
      <main id="main">{children}</main>
      <Footer />
    </div>
  )
}

/** The label and heading that open a section. */
export function Head({ label, title, id, lead, level = 2 }) {
  const H = `h${level}`
  return (
    <div className="sp-head">
      {label && <p className="sp-label">{label}</p>}
      <H id={id} className="sp-h2">
        {title}
      </H>
      {lead && <p className="sp-lead">{lead}</p>}
    </div>
  )
}
