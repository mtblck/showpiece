import { Shell } from './Shell.jsx'
import PAGES from './pages.json'

/** What an address the site doesn't have shows. */
export function Missing() {
  return (
    <Shell>
      <section className="sp-page-hero sp-wrap" aria-labelledby="missing-h1">
        <h1 id="missing-h1" className="sp-display sp-display-page">
          No entry here
        </h1>
        <p className="sp-lead">The page may have moved, or the link may be mistyped. These are the pages Showpiece has:</p>
        <nav className="sp-jump" aria-label="Pages that are here">
          {PAGES.map((page) => (
            <a key={page.key} href={page.path}>
              <span>{page.label}</span>
            </a>
          ))}
        </nav>
      </section>
    </Shell>
  )
}
