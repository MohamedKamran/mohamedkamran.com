---
title: How posts are written
date: 2026-12-03
description: A reference for the Markdown this site understands. Files starting with an underscore are never published.
draft: true
---

Every post is a Markdown file in `writing/content/`. The file name becomes the URL: `folding-actions.md` is published at `/writing/folding-actions/`.

## Text

Write in plain paragraphs. Use *italics*, **bold**, and ==a key phrase== for the cobalt highlight used on the homepage. Straight quotes and double hyphens turn into "curly quotes" and dashes -- automatically.

Links look like [this](https://quadropic.com), and bare URLs work too.

## Notes in the margin

Footnotes become sidenotes beside the paragraph that cites them.[^margin] On narrow screens they fall in just below it.

[^margin]: Like this one. Notes can hold *formatting* and [links](https://quadropic.com) too.

## Other blocks

### A smaller heading

> Block quotes are for other people's words.

- Lists with dashes
- or numbers, `1.`, `2.`

```
code blocks, fenced with three backticks
```

| Tables | use pipes |
|---|---|
| a header row | then a line of dashes |

$$ *E* = *mc*<sup>2</sup> $$

A line wrapped in double dollar signs is set as a centred equation; `<sup>` and `<sub>` work anywhere.

![Alt text describes the image](../media/my-post/photo.jpg "An optional caption")

Put images in `writing/media/<post>/`. Point the same syntax at an `.mp4` or `.webm` file and it becomes a silent, looping video.

---

A line of three dashes draws a short rule between sections.

## Cross-posting

If a post first appeared somewhere else, add `canonical: https://…` to the front matter. Search engines are pointed to the original, and the post shows a "First published on" link.
