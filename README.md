# mohamedkamran.com

Personal site. Plain HTML, CSS and JavaScript with no dependencies, deployed to GitHub Pages.

## Run it locally

```sh
npm run dev        # rebuilds the writing pages, then serves the site at http://localhost:8000
```

## Write a post

Add `writing/content/<slug>.md` (see `writing/content/_guide.md`), or use the editor at
`/writing/editor/` while the dev server runs. Front matter:

```
title: …
date: 2026-12-06
description: One line for the index, feed and link previews.
image: media/<slug>/cover.jpg     # link-preview image
stamp: media/<slug>/stamp.jpg     # small square art for the postage stamp (falls back to image)
pinned: true                      # optional: listed first, with a pin
```

Then run `node writing/build.mjs`. It writes the post pages, `writing/index.html`, the RSS
feed, `sitemap.xml`, `404.html` and the writing section of `index.html`.

## Deploy

Push to `main`. The GitHub Actions workflow runs `npm run build` and publishes `dist/`.
In the repository settings, set Pages → Source to **GitHub Actions** and add the custom domain.

`npm run build` copies only the public files into `dist/` (no Markdown, editor or build code),
fingerprints CSS and JS links so new deploys show up immediately, and fails on broken local links.

## Layout

| Path | What it is |
| --- | --- |
| `index.html` | Homepage, with its intro animation inline |
| `site.css` | Shared styles and self-hosted `@font-face` rules |
| `fonts/` | Self-hosted fonts (Google Fonts, SIL Open Font License) |
| `highlight.js` | Draws the highlighter under key phrases as they scroll into view |
| `scratchpad.js`, `scratchpad/` | The hand-drawn sketches behind every page |
| `writing/lib.js` | Markdown → page rendering, shared by the build and the editor |
| `writing/build.mjs` | Builds the writing section |
| `scripts/dist.mjs` | Assembles `dist/` for deployment |
