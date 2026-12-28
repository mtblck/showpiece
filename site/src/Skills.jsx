import { Cmd, Shell } from './Shell.jsx'
import { ACCENT, SKILLS, SNAP, srcSet } from './data.js'

function Platforms({ title, rows, id }) {
  return (
    <figure className="sp-platforms" aria-labelledby={id}>
      <figcaption id={id} className="sp-label">
        {title}
      </figcaption>
      <dl>
        {rows.map((r) => (
          <div key={r.target}>
            <dt>
              {r.target}
              {r.file && <small>{r.file}</small>}
            </dt>
            <dd>
              <pre tabIndex={0}>
                <code translate="no">{r.code}</code>
              </pre>
            </dd>
          </div>
        ))}
      </dl>
    </figure>
  )
}

export function Skills() {
  return (
    <Shell current="skills">
      <section className="sp-page-hero sp-wrap" aria-labelledby="skills-h1">
        <p className="sp-label">Skills</p>
        <h1 id="skills-h1" className="sp-display sp-display-page">
          Five entries
        </h1>
        <p className="sp-lead">
          Each one reads a file the last one wrote. Each has a checker you can run without Claude, in plain Node.
        </p>
        <nav aria-label="Skills on this page" className="sp-jump">
          {SKILLS.map((s) => (
            <a key={s.key} href={`#${s.key}`}>
              <span>{s.key}</span>
            </a>
          ))}
        </nav>
      </section>

      {SKILLS.map((s, i) => (
        <section
          key={s.key}
          id={s.key}
          className={s.wide ? 'sp-skill sp-skill-wide sp-wrap' : 'sp-skill sp-wrap'}
          aria-labelledby={`${s.key}-h`}
        >
          <div className="sp-skill-head">
            <p className="sp-label">
              Entry {String(i + 1).padStart(3, '0')}
              {s.status === 'soon' && <span className="sp-tag">Coming soon</span>}
            </p>
            <h2 id={`${s.key}-h`} className="sp-skill-name">
              {s.key}
            </h2>
          </div>
          <div className="sp-skill-body">
            <p className="sp-lead">{s.line}</p>
            <dl className="sp-facts">
              <div>
                <dt>Reads</dt>
                <dd>{s.reads}</dd>
              </div>
              <div>
                <dt>Writes</dt>
                <dd>{s.writes}</dd>
              </div>
              <div>
                <dt>Checks</dt>
                <dd>{s.checks}</dd>
              </div>
            </dl>
            {s.shows && (
              <div className={s.shows.length > 1 ? 'sp-shows sp-shows-2' : 'sp-shows'}>
                {s.shows.map((m) => (
                  <figure key={m.src} className={m.phone ? 'sp-show sp-show-phone' : 'sp-show'}>
                    <img
                      src={m.src}
                      srcSet={srcSet(m.src, m.w)}
                      sizes={
                        s.shows.length > 1
                          ? '(min-width: 1440px) 612px, (min-width: 521px) 48vw, 92vw'
                          : '(min-width: 1440px) 820px, (min-width: 960px) 57vw, 96vw'
                      }
                      alt={m.alt}
                      width={m.w}
                      height={m.h}
                      loading="lazy"
                      decoding="async"
                    />
                    <figcaption>{m.caption}</figcaption>
                  </figure>
                ))}
              </div>
            )}
            <Cmd code={s.command} label={`Copy the ${s.key} prompt`} />
            {s.key === 'direct' && (
              <div className="sp-two">
                <Platforms id="accent-cap" title="This site’s accent, from one token" rows={ACCENT} />
                <Platforms id="snap-cap" title="The card flip’s spring, from one token" rows={SNAP} />
              </div>
            )}
          </div>
        </section>
      ))}
    </Shell>
  )
}
