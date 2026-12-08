<!-- The idea of designing from studied references is adapted from ethanplusai/designtaste (MIT, see NOTICE). -->

# Precedents: the site's profile and its field

Before the concepts, write down what kind of site this is, then study the strongest sites in the
same business space. The aim is to know the field well enough to break from it on purpose. You
keep the conventions visitors rely on, and the concept owns everything else. You don't copy, and
you don't follow the majority's look.

designtaste's rule, that every value comes from a reference, is left out on purpose here.
Showpiece's values come from the concept, and Creativity is scored on originality [R1]. Why the
conventions matter is in [R14].

## 1. The profile

Write it into the Brief in `DESIGN.md`. Each line is a fact or a marked assumption:

- **Field:** the business space in the words a visitor would use ("a neighborhood sourdough
  bakery", "a B2B tide-data API"), plus the closest Awwwards category from the list below.
- **Offer:** what they sell or do, and its price point or scale (one shop, a chain, a solo
  studio, a funded startup).
- **Audience** (already in the Brief): add where visitors arrive from (search, a link, the shop
  window, an app store) and on what device.
- **Compared with:** the two to four sites a visitor would hold this one against. These are
  usually real local or direct competitors, not award winners.
- **Tone:** three words taken from the person's own copy, menu, or way of talking. Don't pick
  them from a mood list.
- **Must keep:** logo, brand color, a typeface people know, product names. Write "none" when
  there's nothing.

## 2. Find the field

Pick three to five precedents. Take two from each pool when you can:

1. **Award work in the category.** Awwwards lists winning and nominated sites by category at
   `https://www.awwwards.com/websites/<category>/` (newest first, `?page=2` and on). Categories
   read on 2026-12-08: architecture, art-illustration, business-corporate, culture-education,
   design-agencies, e-commerce, events, experimental, fashion, film-tv, food-drink,
   games-entertainment, hotel-restaurant, institutions, luxury, magazine-newspaper-blog,
   mobile-apps, music-sound, photography, promotional, real-estate, social-responsibility,
   sports, startups, technology, web-interactive, other. Each site has a page at `/sites/<slug>`
   with its jury scores when it won. Awwwards blocks the cloud sandbox, so open it in a
   browser tool on the person's computer. The jury's `calibrate.mjs add <site page>` reads the
   same pages.
2. **The real competitors.** These are the sites from "Compared with", or a web search for the
   field and the place ("sourdough bakery Portland"). They show what visitors expect: what
   comes first, what they look for, and what every site in the field answers.
3. **The person's own references,** when they gave any. A reference the person likes outranks
   both pools for tone. It never decides the concept.

Leave out a site that needs a login, has a bot check, or is down. Don't fill in forms or
click anything that sends data.

## 3. Read each one

For each precedent:

```bash
node <skill>/scripts/extract.mjs <url> --out design/precedents/<name>
```

Read `style.md` and the screenshots: theme, type families and display size, palette by share,
imagery, section order, radius and motion. Then visit it once at 390 px. For an effect you want
to understand, follow "Studying an effect on a live site" in `site/references/motion.md`.

Write one row per site in the **Precedents** table in `DESIGN.md`:

| Site | Pool | What it does | What visitors get from it |
|---|---|---|---|
| name and URL | award, competitor or theirs | theme, type, imagery, structure and signature, in a line | the job it answers first: menu and hours, pricing, the work, booking |

## 4. Conventions and breaks

Under the table, write two short lists:

- **Keep:** what the field agrees on that serves the visitor. These are usually information
  and order: hours and the address above the fold for a restaurant, prices one tap away in
  e-commerce, the work first on a portfolio. Breaking these costs Usability (30% of the score)
  [R1]. Keep them in the wireframes.
- **Break:** what the field agrees on that is only habit. These are usually looks: every
  bakery in warm cream with a script logo, every developer tool dark with a purple glow. The
  concept should leave at least one of these behind, and the genericness test (step 8) checks
  that it did.

## 5. Use it in the concepts

- Score originality against the table. A concept that one precedent already does, or would do
  with its name swapped in, gets 1 or 2. This is the swap test from `concepts.md`, run against
  real sites.
- A precedent can lend a mechanism (how a menu filters, how a gallery advances), rebuilt in the
  concept's verb. It never lends its signature, its palette or its type pairing.
- Don't take values from a precedent's `style.json` for the new system. They are evidence of
  the field, not a palette to pick from. The one exception is the person's own current site in
  a redesign, whose "Must keep" items carry over.
