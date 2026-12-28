# Showpiece's site

The three pages at [mattblack.space/skills/showpiece/](https://mattblack.space/skills/showpiece/). The version it shows comes from `../.claude-plugin/plugin.json`; the words about the skills and the site's own scores are in `src/data.js`, so change them there when a skill changes. [DESIGN.md](DESIGN.md) says why the pages look as they do, `design/tokens.json` holds the colors and type, and `media/` the scenes that `og.png` and the loop are rendered from.

What it shares with the other skill sites (build, theme, menus, browser checks) is [site-kit](https://github.com/mtblck/site-kit), pinned to a commit in `package.json`.

```
npm install
npm run dev
npm run build     # lint, build and check, into dist/skills/showpiece/
npm run verify    # the shared browser checks; CHROME_PATH uses an installed Chrome
npm run fonts     # after changing a font package
```

A merge to `main` deploys it as its own Vercel project, with `site/` as the root directory. The portfolio at mattblack.space sends `/skills/showpiece/` to that project, and the project's own address redirects there. On a preview deployment, open `/skills/showpiece/`: its bare address goes to the live site.
