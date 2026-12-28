import { Head, Shell } from './Shell.jsx'
import { ScoreCards } from './ScoreCards.jsx'
import { LIMITS, SCORECARD, SHOTS, WEIGHTED } from './data.js'

export function Jury() {
  return (
    <Shell current="jury">
      <section className="sp-page-hero sp-page-hero-split sp-wrap" aria-labelledby="jury-h1">
        <div className="sp-page-hero-text">
          <p className="sp-label">Jury</p>
          <h1 id="jury-h1" className="sp-display sp-display-page">
            No evidence, <span className="sp-nowrap">no points</span>
          </h1>
          <p className="sp-lead">
            The jury shoots a site the way a reviewer would use it, then hands the screenshots, and nothing else, to a
            critic that has never seen the brief or the code.
          </p>
        </div>
        <div className="sp-weights-box">
          <h2 id="weights-title" className="sp-label">
            Four criteria, weighted the way Awwwards publishes them
          </h2>
          <ol className="sp-weights" aria-labelledby="weights-title">
          {SCORECARD.criteria.map((c) => (
            <li key={c.key} style={{ '--w': c.weight }}>
              <span className="sp-weights-bar" aria-hidden="true" />
              <span className="sp-weights-name">{c.name}</span>
              <span className="sp-weights-pct">{c.weight}%</span>
            </li>
          ))}
          </ol>
        </div>
      </section>

      <section className="sp-section sp-wrap sp-split" aria-labelledby="shots-title">
        <Head label="What it shoots" id="shots-title" title="Every page, eight ways." />
        <dl className="sp-shots">
          {SHOTS.map((s) => (
            <div key={s.k}>
              <dt>{s.k}</dt>
              <dd>{s.v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="numbers" className="sp-section sp-wrap sp-split" aria-labelledby="two-title">
        <Head
          label="Two numbers"
          id="two-title"
          title="What the critic saw, and what a phone would feel."
        />
        <dl className="sp-readout">
          <div>
            <dt>Weighted</dt>
            <dd>
              <b>{WEIGHTED}</b>
              The critic’s four scores on the weights above. It isn’t a guess at what a real jury would give:{' '}
              <a className="sp-link" href="#limits">the small print</a> says why.
            </dd>
          </div>
          <div>
            <dt>Phone visitor</dt>
            <dd>
              <b>{SCORECARD.phone}</b>
              Measured, not judged: Core Web Vitals on a throttled phone, WCAG reflow and target size, scroll frame
              rate and the headline held sideways. A plain page can score 10.
            </dd>
          </div>
        </dl>
        <p className="sp-readout-note">Both numbers are this site’s, from the same run as the cards.</p>
      </section>

      <section className="sp-section sp-wrap" aria-labelledby="this-title">
        <Head
          label="This site"
          id="this-title"
          title="The cards on the overview are real."
          lead="Point at a card, or tap it, to turn it to the evidence the critic gave."
        />
        <div className="sp-jury-this">
        <div className="sp-jury-cards">
          <ScoreCards />
        </div>
        {SCORECARD.fixes.length > 0 && (
          <div className="sp-fixes">
            <h3>What would raise it most</h3>
            <ul>
              {SCORECARD.fixes.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        )}
        </div>
      </section>

      <section id="limits" className="sp-section sp-wrap sp-split" aria-labelledby="limits-title">
        <Head label="Small print" id="limits-title" title="What the numbers are not." />
        <ul className="sp-rules">
          {LIMITS.map((l) => (
            <li key={l}>
              <p>{l}</p>
            </li>
          ))}
        </ul>
      </section>
    </Shell>
  )
}
