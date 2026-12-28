import { useEffect, useRef, useState } from 'react'
import { track } from 'site-kit'
import { SCORECARD, WEIGHTED } from './data.js'

/**
 * One judge's card. Pointing at it turns it over to the evidence behind the
 * number; a tap, a click or Enter pins it turned until the next one. Both faces
 * stay in the accessibility tree, so a screen reader hears the score and the
 * evidence whichever way up it is.
 */
function Card({ c, i }) {
  const [hover, setHover] = useState(false)
  const [pinned, setPinned] = useState(false)
  const turned = hover || pinned
  return (
    // The pointer is tracked on the card's slot, which never turns. On the turning button, a pointer near a
    // side edge fell outside the narrowing card mid-turn, turned it back, re-entered, and flickered.
    <li
      className="sp-card"
      style={{ '--i': i }}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(false)}
    >
      <div className="sp-card-sway">
        <button
          type="button"
          className={turned ? 'sp-card-flip is-turned' : 'sp-card-flip'}
          aria-pressed={pinned}
          onClick={() => {
            // A tap or click that turns the card to its evidence counts once per card per page load; hovers don't.
            if (!pinned) track('card_turned', c.key)
            setPinned(!pinned)
          }}
        >
          <span className="sp-card-face sp-card-front">
            <span className="sp-card-crit">
              {c.name} <span className="sp-card-weight">{c.weight}%</span>
            </span>
            <span className="sp-card-num">{c.score}</span>
            <span className="sp-card-of">out of 10</span>
          </span>
          <span className="sp-card-face sp-card-back">
            <span className="sp-card-crit">Evidence</span>
            <span className="sp-card-line">{c.line}</span>
          </span>
        </button>
      </div>
    </li>
  )
}

/**
 * The signature: four judges' cards held up over the page, raised one after
 * another (CSS, so the prerendered page and reduced motion need no script) and
 * swaying slightly for a few seconds each time they come into view.
 */
export function ScoreCards({ caption = true }) {
  const ref = useRef(null)
  useEffect(() => {
    const row = ref.current
    const io = new IntersectionObserver(([entry]) => row.classList.toggle('is-live', entry.isIntersecting))
    io.observe(row)
    return () => io.disconnect()
  }, [])
  return (
    <figure className="sp-scores" aria-labelledby="sp-tally">
      <ul ref={ref} className="sp-cards" aria-label="This site’s scores from Showpiece’s jury">
        {SCORECARD.criteria.map((c, i) => (
          <Card key={c.key} c={c} i={i} />
        ))}
      </ul>
      {caption && (
        <figcaption id="sp-tally" className="sp-tally">
          <span>
            <b>{WEIGHTED}</b> weighted
          </span>
          <span>
            <b>{SCORECARD.phone}</b> phone visitor
          </span>
          <span className="sp-tally-when">
            This site, scored {SCORECARD.date} by Showpiece {SCORECARD.version}.{' '}
            <a className="sp-tally-link" href="/skills/showpiece/jury/#numbers">What the numbers mean</a>
          </span>
        </figcaption>
      )}
    </figure>
  )
}
