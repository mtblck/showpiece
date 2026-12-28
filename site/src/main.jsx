import { bootSkillSite } from 'site-kit'
import './fonts.css'
import './generated/tokens.css'
import './styles/index.css'
import { PAGE_COMPONENTS } from './Pages.jsx'
import PAGES from './pages.json'

bootSkillSite('showpiece', PAGES, PAGE_COMPONENTS)
