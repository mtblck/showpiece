import { Cmd, Head, Shell } from './Shell.jsx'
import { ScoreCards } from './ScoreCards.jsx'
import { Loop } from './Loop.jsx'
import { INSTALL, CONCEPTS, CONCEPT_KEYS, GENERIC, LOOP, PROMISES, RUN, SKILLS, pathOf, srcSet } from './data.js'

export function Home() {
  return (
    <Shell current="home">
      <section className="sp-hero sp-wrap" aria-labelledby="sp-title">
        <div className="sp-hero-text">
          <p className="sp-label">A Claude Code plugin for websites, apps soon</p>
          <h1 id="sp-title" className="sp-display">
            Scored before <span className="sp-circled">it ships</span>
          </h1>
          <p className="sp-lead">
            Showpiece art-directs a website from one line, builds it, and scores it the way award juries do, with the
            screenshot behind every number. It made this site. These are its scores. iOS and Android apps are coming soon.
          </p>
          <p className="sp-hero-links">
            <a className="sp-btn" href="#run">
              <span>See the run</span>
            </a>
            <a className="sp-link" href={pathOf('jury')}>
              How the jury scores
            </a>
          </p>
        </div>
        <ScoreCards />
      </section>

      <section id="run" className="sp-section sp-wrap" aria-labelledby="run-title">
        <Head
          label="The run"
          id="run-title"
          title="Brief in. Score out."
          lead="Five steps, five skills, one design system the whole way through. Each step hands the next a file it can check."
        />
        <div className="sp-run-block">
          <Loop media={LOOP} />
          <ol className="sp-run">
            {RUN.map((r) => (
              <li key={r.step}>
                <h3>{r.step}</h3>
                <p>{r.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="sp-section sp-wrap" aria-labelledby="skills-title">
        <Head label="Five skills" id="skills-title" title="Ask in words, or call one by name." />
        <ul className="sp-index">
          {SKILLS.map((s) => (
            <li key={s.key}>
              <a href={`${pathOf('skills')}#${s.key}`}>
                <span className="sp-index-name">
                  {s.key}
                  {s.status === 'soon' && <span className="sp-tag">Coming soon</span>}
                </span>
                <span className="sp-index-line">{s.line}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="sp-section sp-wrap sp-made" aria-labelledby="made-title">
        <Head
          label="Made with itself"
          id="made-title"
          title="Three ideas went in. One got the card."
          lead="The direct skill wrote three concepts for this site and scored each before anything was built. The media skill drew each one at the same scale, so you can judge them yourself."
        />
        <ol className="sp-concepts">
          {CONCEPTS.map((c) => (
            <li key={c.letter} className={c.picked ? 'sp-concept is-picked' : 'sp-concept'}>
              <figure className="sp-concept-mock">
                <img
                  src={c.img}
                  srcSet={srcSet(c.img, 1600)}
                  sizes="(min-width: 1440px) 721px, (min-width: 1100px) 50vw, 96vw"
                  alt={c.alt}
                  width="1600"
                  height="1000"
                  loading="lazy"
                  decoding="async"
                />
              </figure>
              <div className="sp-concept-text">
                <h3>
                  <span className="sp-concept-letter">{c.letter}</span> {c.territory}
                  {c.picked && <span className="sp-tag sp-tag-accent">Picked</span>}
                </h3>
                <p>{c.idea}</p>
                <dl className="sp-concept-scores">
                  {CONCEPT_KEYS.map((k, i) => (
                    <div key={k.abbr}>
                      <dt>
                        <span className="sp-concept-n">{c.scores[i]}</span>
                        {k.name}
                      </dt>
                      <dd>{c.why[i]}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </li>
          ))}
        </ol>
        <p className="sp-sheet-key">Scored 1 to 5. Originality, fit and feasibility: higher is better. Portability: lower is better.</p>
        <div className="sp-generic">
          <p className="sp-label">What a generic model would have made</p>
          <p className="sp-generic-text">{GENERIC}</p>
          <p>So none of that is here.</p>
        </div>
      </section>

      <section className="sp-section sp-wrap" aria-labelledby="rules-title">
        <Head label="House rules" id="rules-title" title="What it won’t do." />
        <ul className="sp-rules">
          {PROMISES.map(([t, d]) => (
            <li key={t}>
              <h3>{t}</h3>
              <p>{d}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="sp-section sp-wrap" id="install" aria-labelledby="install-title">
        <div className="sp-placard">
          <p className="sp-label">Entry 001 · Showpiece</p>
          <h2 id="install-title" className="sp-h2">
            Install
          </h2>
          <p>In Claude Code:</p>
          <Cmd code={INSTALL} label="Copy the install commands" />
          <p>Then ask for it in words:</p>
          <ul className="sp-asks">
            <li>“Art-direct a site for my bakery in Portland”</li>
            <li>“Build it”</li>
            <li>“Score my site the way a jury would”</li>
          </ul>
        </div>
      </section>
    </Shell>
  )
}
