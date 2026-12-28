import { LoopVideo } from 'site-kit'

/** A loop rendered by Showpiece's media skill. */
export const Loop = ({ media }) => (
  <LoopVideo media={media} id="sp-loop-alt" className="sp-loop" buttonClass="sp-loop-toggle" srClass="sp-sr" />
)
