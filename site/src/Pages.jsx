import { Home } from './Home.jsx'
import { Skills } from './Skills.jsx'
import { Jury } from './Jury.jsx'
import { Missing } from './Missing.jsx'

/** Each Showpiece page's component, by its key in pages.json (and its body's data-page). '404' is the not-found page. */
export const PAGE_COMPONENTS = { home: Home, skills: Skills, jury: Jury, 404: Missing }
