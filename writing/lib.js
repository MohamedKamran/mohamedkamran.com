// Shared by the editor (browser) and build.mjs (Node): Markdown -> pages.
// No dependencies. Posts live in writing/content/<slug>.md with front matter:
//
//   ---
//   title: On folding actions
//   date: 2026-12-03
//   description: One line for the index, feeds and link previews.
//   draft: false
//   ---
//
// Supported: ## / ### headings, paragraphs, *em*, **strong**, ==key phrase==,
// `code`, ``` fences, > quotes, - and 1. lists, | tables |, ---, [links](url),
// ![alt](src "caption") for images and .mp4/.webm videos, $$ equation $$ lines,
// <sup>/<sub>, and footnotes ([^1] ... [^1]: note) which render as margin sidenotes.
// Optional front matter: `canonical: <url>` for posts first published elsewhere.

export const SITE = {
  url: "https://mohamedkamran.com",
  author: "Mohamed Kamran",
  title: "Writing — Mohamed Kamran",
  description: "Essays and notes by Mohamed Kamran on AI that learns from experience.",
};

// ---------- Small helpers ----------

export function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function slugify(s) {
  return String(s)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function safeUrl(url) {
  const u = url.trim();
  return /^(https?:|mailto:|\/|\.|#)/i.test(u) || !/^[a-z][a-z0-9+.-]*:/i.test(u) ? u : "#";
}

// Escaped text with typographic quotes and dashes, for titles and descriptions.
const typo = (s) => smartypants(escapeHtml(s));

const dateFormat = (iso, opts) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return isNaN(d) ? iso : d.toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });
};
export const longDate = (iso) => dateFormat(iso, { day: "numeric", month: "long", year: "numeric" });
export const shortDate = (iso) => dateFormat(iso, { day: "numeric", month: "short" });

export function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// ---------- Front matter ----------

export function parsePost(source, fallbackSlug = "") {
  const text = source.replace(/\r\n?/g, "\n");
  const meta = {};
  let body = text;
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (m) {
    body = text.slice(m[0].length);
    for (const line of m[1].split("\n")) {
      const kv = line.match(/^([A-Za-z_]+)\s*:\s*(.*)$/);
      if (kv) meta[kv[1].toLowerCase()] = kv[2].trim().replace(/^(["'])(.*)\1$/, "$2");
    }
  }
  const title = meta.title || "Untitled";
  const KNOWN = ["title", "date", "description", "draft", "slug"];
  const extra = Object.fromEntries(Object.entries(meta).filter(([k]) => !KNOWN.includes(k)));
  const words = body.replace(/```[\s\S]*?```/g, " ").split(/\s+/).filter(Boolean).length;
  return {
    slug: slugify(meta.slug || fallbackSlug || title) || "untitled",
    title,
    date: /^\d{4}-\d{2}-\d{2}$/.test(meta.date || "") ? meta.date : today(),
    description: meta.description || "",
    draft: /^(true|yes|1)$/i.test(meta.draft || ""),
    canonical: /^https?:\/\//.test(meta.canonical || "") ? meta.canonical : "",
    pinned: /^(true|yes|1)$/i.test(meta.pinned || ""),
    image: meta.image || "", // relative to writing/, e.g. media/my-post/cover.jpg
    stamp: meta.stamp || "", // small square art for the stamp; falls back to image
    extra, // other front matter keys, kept when the editor re-saves
    body,
    words,
    minutes: Math.max(1, Math.round(words / 230)),
  };
}

export function serializePost({ title, date, description, draft, body, extra = {} }) {
  const clean = (s) => String(s || "").replace(/\n/g, " ").trim();
  return [
    "---",
    `title: ${clean(title)}`,
    `date: ${clean(date)}`,
    `description: ${clean(description)}`,
    `draft: ${draft ? "true" : "false"}`,
    ...Object.entries(extra).map(([k, v]) => `${k}: ${clean(v)}`),
    "---",
    "",
    String(body || "").replace(/^\n+/, ""),
  ].join("\n").replace(/\n*$/, "\n");
}

// ---------- Markdown ----------

function smartypants(s) {
  return s
    .replace(/-{2,3}/g, "—")
    .replace(/\.\.\./g, "…")
    .replace(/(^|[\s(\[{"—–])'/g, "$1‘")
    .replace(/'/g, "’")
    .replace(/(^|[\s(\[{—–])&quot;/g, "$1“")
    .replace(/&quot;/g, "”");
}

function inline(src, ctx) {
  const stash = [];
  const keep = (html) => `\u0000${stash.push(html) - 1}\u0000`;
  let s = escapeHtml(src);

  s = s.replace(/`([^`]+)`/g, (_, code) => keep(`<code>${code}</code>`));
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, alt, url) =>
    keep(`<img src="${safeUrl(url)}" alt="${alt}" loading="lazy" decoding="async">`));
  s = s.replace(/\[\^([^\]\s]+)\]/g, (_, id) => {
    const n = ctx.noteNumber(id);
    return keep(`<a class="fn-ref" href="#note-${n}" id="ref-${n}" aria-label="Note ${n}">${n}</a>`);
  });
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, url) => {
    const href = safeUrl(url);
    const ext = /^https?:/i.test(href) ? ' rel="noopener"' : "";
    return keep(`<a href="${href}"${ext}>`) + text + keep("</a>");
  });
  s = s.replace(/(^|[^\w])(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, (_, pre, url) =>
    pre + keep(`<a href="${url}" rel="noopener">${url}</a>`));

  s = smartypants(s);
  s = s
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*\w])\*(?=\S)([\s\S]*?\S)\*(?![*\w])/g, "$1<em>$2</em>")
    .replace(/(^|[^\w])_(?=\S)([\s\S]*?\S)_(?!\w)/g, "$1<em>$2</em>")
    .replace(/==(?=\S)([\s\S]*?\S)==/g, '<span class="key">$1</span>')
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, "<del>$1</del>")
    .replace(/ {2,}\n/g, "<br>\n");

  s = s.replace(/&lt;(\/?)(sup|sub)&gt;/g, "<$1$2>");
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => stash[i]);
}

const BLOCK_START = /^(```|#{1,4}\s|>|\||\$\$|[-*+]\s|\d+[.)]\s|(-{3,}|\*{3,}|_{3,})\s*$|\[\^[^\]]+\]:)/;

// Returns { blocks: [{ type, html, notes: [n] }], notes: Map(n -> html), headings }
export function renderMarkdown(md) {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const order = new Map(); // footnote id -> number
  const defs = new Map(); // footnote id -> raw text
  const headings = [];
  const usedIds = new Set();
  let current = null; // notes referenced in the block being rendered

  const ctx = {
    noteNumber(id) {
      if (!order.has(id)) order.set(id, order.size + 1);
      const n = order.get(id);
      if (current && !current.includes(n)) current.push(n);
      return n;
    },
  };
  const render = (text, fn = inline) => {
    current = [];
    const html = fn(text, ctx);
    const notes = current;
    current = null;
    return { html, notes };
  };

  // First pass: lift out footnote definitions (with indented continuation lines).
  const rest = [];
  for (let i = 0; i < lines.length; i++) {
    const def = lines[i].match(/^\[\^([^\]]+)\]:\s*(.*)$/);
    if (!def) {
      rest.push(lines[i]);
      continue;
    }
    let text = def[2];
    while (i + 1 < lines.length && /^( {2,}|\t)\S/.test(lines[i + 1])) text += " " + lines[++i].trim();
    defs.set(def[1], text);
  }

  const blocks = [];
  for (let i = 0; i < rest.length; ) {
    const line = rest[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    const fence = line.match(/^```\s*([\w-]*)/);
    if (fence) {
      const code = [];
      i++;
      while (i < rest.length && !/^```\s*$/.test(rest[i])) code.push(rest[i++]);
      i++;
      const lang = fence[1] ? ` class="language-${escapeHtml(fence[1])}"` : "";
      blocks.push({ type: "code", html: `<pre><code${lang}>${escapeHtml(code.join("\n"))}</code></pre>`, notes: [] });
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.*?)\s*#*$/);
    if (heading) {
      const level = Math.min(4, Math.max(2, heading[1].length + (heading[1].length === 1 ? 1 : 0)));
      const { html, notes } = render(heading[2]);
      let id = slugify(heading[2].replace(/\[\^[^\]]+\]/g, "")) || "section";
      for (let k = 2; usedIds.has(id); k++) id = `${id.replace(/-\d+$/, "")}-${k}`;
      usedIds.add(id);
      headings.push({ level, id, text: heading[2] });
      blocks.push({ type: `h${level}`, id, html, notes });
      i++;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      blocks.push({ type: "hr", html: '<hr class="rule">', notes: [] });
      i++;
      continue;
    }

    if (/^>/.test(line)) {
      const quote = [];
      while (i < rest.length && /^>/.test(rest[i])) quote.push(rest[i++].replace(/^>\s?/, ""));
      const paras = quote.join("\n").split(/\n\s*\n/);
      const { html, notes } = render(paras, (ps, c) =>
        ps.map((p) => `<p>${inline(p.trim(), c)}</p>`).join(""));
      blocks.push({ type: "quote", html: `<blockquote>${html}</blockquote>`, notes });
      continue;
    }

    const listMatch = line.match(/^([-*+]|\d+[.)])\s+/);
    if (listMatch) {
      const ordered = /\d/.test(listMatch[1]);
      const marker = ordered ? /^\d+[.)]\s+/ : /^[-*+]\s+/;
      const items = [];
      while (i < rest.length) {
        if (marker.test(rest[i])) items.push(rest[i++].replace(marker, ""));
        else if (rest[i].trim() && /^\s+\S/.test(rest[i]) && items.length) items[items.length - 1] += " " + rest[i++].trim();
        else break;
      }
      const tag = ordered ? "ol" : "ul";
      const start = ordered ? parseInt(line, 10) : 1;
      const { html, notes } = render(items, (its, c) =>
        its.map((t) => `<li>${inline(t, c)}</li>`).join(""));
      const startAttr = ordered && start !== 1 ? ` start="${start}"` : "";
      blocks.push({ type: "list", html: `<${tag}${startAttr}>${html}</${tag}>`, notes });
      continue;
    }

    const image = line.trim().match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
    if (image) {
      const { html: caption, notes } = image[3] ? render(image[3]) : { html: "", notes: [] };
      const src = escapeHtml(safeUrl(image[2]));
      const alt = escapeHtml(image[1]);
      const media = /\.(mp4|webm|mov)(\?|#|$)/i.test(image[2])
        ? `<video src="${src}" aria-label="${alt}" autoplay muted loop playsinline preload="metadata"></video>`
        : `<img src="${src}" alt="${alt}" loading="lazy" decoding="async">`;
      blocks.push({ type: "figure", html: `<figure>${media}${caption ? `<figcaption>${caption}</figcaption>` : ""}</figure>`, notes });
      i++;
      continue;
    }

    const eq = line.trim().match(/^\$\$\s*(.+?)\s*\$\$$/);
    if (eq) {
      const { html, notes } = render(eq[1]);
      blocks.push({ type: "eq", html: `<p class="eq" role="math">${html}</p>`, notes });
      i++;
      continue;
    }

    if (/^\|/.test(line) && /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(rest[i + 1] || "")) {
      const cells = (row) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const align = cells(rest[i + 1]).map((c) => (/^:-+:$/.test(c) ? "center" : /-:$/.test(c) ? "right" : ""));
      const head = cells(line);
      const rows = [];
      i += 2;
      while (i < rest.length && /^\|/.test(rest[i])) rows.push(cells(rest[i++]));
      const { html, notes } = render(null, (_, c) => {
        const cell = (tag, text, k) => `<${tag}${align[k] ? ` style="text-align:${align[k]}"` : ""}>${inline(text, c)}</${tag}>`;
        return `<thead><tr>${head.map((t, k) => cell("th", t, k)).join("")}</tr></thead><tbody>${rows
          .map((r) => `<tr>${head.map((_, k) => cell("td", r[k] || "", k)).join("")}</tr>`)
          .join("")}</tbody>`;
      });
      blocks.push({ type: "table", html: `<div class="table-wrap"><table>${html}</table></div>`, notes });
      continue;
    }

    const para = [];
    while (i < rest.length && rest[i].trim() && !(para.length && BLOCK_START.test(rest[i]))) para.push(rest[i++]);
    const { html, notes } = render(para.join("\n"));
    blocks.push({ type: "p", html: `<p>${html}</p>`, notes });
  }

  // Footnote bodies, numbered by first reference; unreferenced ones go last.
  for (const id of defs.keys()) if (!order.has(id)) order.set(id, order.size + 1);
  const notes = new Map();
  for (const [id, n] of order) {
    const raw = defs.get(id);
    notes.set(n, raw === undefined ? '<span class="missing">Missing note</span>' : inline(raw, ctx));
  }
  // Unreferenced definitions hang off the last block.
  const referenced = new Set(blocks.flatMap((b) => b.notes));
  const orphans = [...notes.keys()].filter((n) => !referenced.has(n));
  if (orphans.length && blocks.length) blocks[blocks.length - 1].notes.push(...orphans);

  return { blocks, notes, headings };
}

// Lay blocks onto the monograph grid, with sidenotes in the margin column
// beside the block that cites them.
export function renderArticle(md) {
  const { blocks, notes, headings } = renderMarkdown(md);
  const out = [];
  let run = [];
  let runNotes = [];

  const flush = () => {
    if (!run.length) return;
    const aside = runNotes.length
      ? `\n  <aside class="margin-col sidenote">${runNotes
          .map((n) => `<p id="note-${n}"><a class="note-num" href="#ref-${n}" aria-label="Back to note ${n} in text">${n}</a> ${notes.get(n)}</p>`)
          .join("")}</aside>`
      : "";
    out.push(`<div class="band essay">\n  <div class="main-col">\n    ${run.join("\n    ")}\n  </div>${aside}\n</div>`);
    run = [];
    runNotes = [];
  };

  for (const b of blocks) {
    if (b.type === "h2") {
      flush();
      out.push(`<div class="band section-head post-section">\n  <div class="main-col"><h2 id="${b.id}" class="section-title">${b.html}</h2></div>${
        b.notes.length ? `\n  <aside class="margin-col sidenote">${b.notes.map((n) => `<p id="note-${n}"><a class="note-num" href="#ref-${n}">${n}</a> ${notes.get(n)}</p>`).join("")}</aside>` : ""
      }\n</div>`);
      continue;
    }
    // A block that cites notes gets a band of its own, so on narrow screens
    // its notes fall directly beneath it rather than after later paragraphs.
    if (b.notes.length) flush();
    const html = b.type === "h3" || b.type === "h4" ? `<${b.type} id="${b.id}">${b.html}</${b.type}>` : b.html;
    run.push(html);
    runNotes.push(...b.notes);
    if (b.notes.length) flush();
  }
  flush();
  return { html: out.join("\n"), headings, noteCount: notes.size };
}

// ---------- Page templates ----------

function head({ title, description, url, canonical = url, root, type = "website", extra = "" }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#f3f3f0">
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:url" content="${url}">
    <meta property="og:type" content="${type}">
    <meta name="twitter:card" content="summary">
    <meta name="twitter:creator" content="@kamranthecaesar">
    <link rel="canonical" href="${escapeHtml(canonical)}">
    <link rel="icon" href="${root}favicon.svg" type="image/svg+xml">
    <link rel="alternate" type="application/rss+xml" title="${escapeHtml(SITE.title)}" href="${root}writing/feed.xml">
    <link rel="preload" href="${root}fonts/newsreader-latin.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="${root}fonts/cormorant-garamond-latin.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="${root}site.css">
    <link rel="stylesheet" href="${root}writing/writing.css">${extra}
  </head>`;
}

// The hand-drawn sketches that drift behind every page (see /scratchpad.js).
function scratchpadCanvas(layout = "flow") {
  return `<canvas class="scratchpad" id="scratchpad" aria-hidden="true"${layout ? ` data-layout="${layout}"` : ""}></canvas>`;
}

function scratchpadScripts(root) {
  return ["scratchpad/ink.js", "scratchpad/drawings.js", "scratchpad/layout.js", "scratchpad.js", "highlight.js"]
    .map((src) => `<script src="${root}${src}" defer></script>`)
    .join("\n    ");
}

function siteFooter(root) {
  return `<footer class="content-section post-footer" aria-label="Site">
        <div class="band colophon-body">
          <div class="main-col">
            <ul class="directory">
              <li><a href="https://x.com/kamranthecaesar"><span class="dir-name">X</span><span class="dir-handle">@kamranthecaesar</span><span class="arrow" aria-hidden="true">&#8599;</span></a></li>
              <li><a href="https://www.linkedin.com/in/mohamedkamran/"><span class="dir-name">LinkedIn</span><span class="dir-handle">/in/mohamedkamran</span><span class="arrow" aria-hidden="true">&#8599;</span></a></li>
              <li><a href="https://quadropic.com"><span class="dir-name">Quadropic</span><span class="dir-handle">quadropic.com</span><span class="arrow" aria-hidden="true">&#8599;</span></a></li>
            </ul>
          </div>
          <div class="margin-col imprint">
            <p>&copy; ${new Date().getFullYear()} Mohamed Kamran</p>
            <p><a href="${root}writing/feed.xml">RSS</a></p>
          </div>
        </div>
      </footer>`;
}

export function renderPostPage(post, { prev, next } = {}) {
  const root = "../../";
  const url = `${SITE.url}/writing/${post.slug}/`;
  const article = renderArticle(post.body);
  const description = post.description || `${post.title}, by ${SITE.author}.`;
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    datePublished: post.date,
    description,
    author: { "@type": "Person", name: SITE.author, url: SITE.url },
    url,
  }).replace(/</g, "\\u003c");
  const pager = prev || next
    ? `<nav class="band pager" aria-label="More writing">
          <div class="main-col pager-links">
            ${next ? `<a class="pager-next" href="../${next.slug}/"><span class="pager-label">Newer</span><span class="pager-title">${typo(next.title)}</span></a>` : "<span></span>"}
            ${prev ? `<a class="pager-prev" href="../${prev.slug}/"><span class="pager-label">Older</span><span class="pager-title">${typo(prev.title)}</span></a>` : ""}
          </div>
        </nav>`
    : "";

  return `${head({
    title: `${post.title} — ${SITE.author}`,
    description,
    url,
    root,
    type: "article",
    canonical: post.canonical || url,
    extra: `${post.image ? `\n    <meta property="og:image" content="${escapeHtml(new URL(imageSrc(post, ""), `${SITE.url}/writing/`).href)}">\n    <meta name="twitter:image" content="${escapeHtml(new URL(imageSrc(post, ""), `${SITE.url}/writing/`).href)}">` : ""}\n    <meta property="article:published_time" content="${post.date}">\n    <script type="application/ld+json">${jsonLd}</script>`,
  })}
  <body class="writing-page">
    ${scratchpadCanvas("flow")}
    <main class="sheet post">
      <header class="band masthead post-masthead">
        <div class="main-col">
          <p class="crumbs"><a href="${root}">Mohamed Kamran</a><span aria-hidden="true"> / </span><a href="../">Writing</a></p>
          <h1>${typo(post.title)}</h1>
          ${post.description ? `<p class="dek">${typo(post.description)}</p>` : ""}
        </div>
        <aside class="margin-col post-meta" aria-label="Details">
          <p><time datetime="${post.date}">${longDate(post.date)}</time></p>
          <p>${post.minutes} min read</p>${post.canonical ? `
          <p class="origin">First published on <a href="${escapeHtml(post.canonical)}" rel="noopener">${escapeHtml(new URL(post.canonical).hostname.replace(/^www\./, ""))} <span aria-hidden="true">&#8599;</span></a></p>` : ""}
        </aside>
      </header>

      <article class="post-body">
${article.html}
      </article>

      ${pager}
      ${siteFooter(root)}
    </main>
    ${scratchpadScripts(root)}
  </body>
</html>
`;
}

export function renderIndexPage(posts) {
  const root = "../";
  const years = new Map();
  for (const p of posts) {
    const y = p.date.slice(0, 4);
    if (!years.has(y)) years.set(y, []);
    years.get(y).push(p);
  }
  const groups = [...years]
    .map(([year, list]) => `<section class="content-section year-group" aria-labelledby="y-${year}">
        <div class="band section-head">
          <div class="main-col"><h2 id="y-${year}" class="section-title">${year}</h2></div>
        </div>
        <div class="band">
          <div class="main-col">
            <ul class="stamps stamps-lg">
              ${stampItems(list, "")}
            </ul>
          </div>
        </div>
      </section>`)
    .join("\n\n      ");
  const empty = `<section class="content-section">
        <div class="band"><div class="main-col"><p class="empty-note">Nothing here yet—the first essay is on its way.</p></div></div>
      </section>`;

  return `${head({ title: SITE.title, description: SITE.description, url: `${SITE.url}/writing/`, root })}
  <body class="writing-page">
    ${scratchpadCanvas("flow")}
    <main class="sheet">
      <header class="band masthead">
        <div class="main-col">
          <p class="crumbs"><a href="${root}">Mohamed Kamran</a></p>
          <h1>Writing</h1>
          <p class="subtitle">Essays and notes on AI that learns from experience.</p>
        </div>
        <nav class="margin-col top-links" aria-label="Links">
          <a href="feed.xml">RSS <span aria-hidden="true">&#8599;</span></a>
          <a href="https://x.com/kamranthecaesar">X <span aria-hidden="true">&#8599;</span></a>
        </nav>
      </header>

      ${posts.length ? groups : empty}

      ${siteFooter(root)}
    </main>
    ${scratchpadScripts(root)}
  </body>
</html>
`;
}

// Fragments patched into the homepage between <!-- writing:… --> markers.
const RECENT_ON_HOME = 4;

// A post's image as a URL from the page at `base` ("" for writing/, "writing/" for the homepage).
function imageSrc(post, base, path = post.image) {
  return /^https?:\/\//.test(path) ? path : base + path.replace(/^(\.\.\/)+|^\/+|^writing\//g, "");
}

// Pushpin shown beside the date of pinned posts.
const PIN_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>';

function stampItems(posts, base) {
  return posts
    .map((p, i) => `<li style="--tilt: ${["-3.2deg", "2.4deg", "-1.6deg"][i % 3]}">
                <a class="stamp-link" href="${base}${p.slug}/">
                  <span class="stamp">
                    <span class="stamp-paper">${p.stamp || p.image
                      ? `<img src="${escapeHtml(imageSrc(p, base, p.stamp || p.image))}" alt="" loading="lazy" decoding="async">`
                      : `<span class="stamp-blank">${typo(p.title)}</span>`}</span>
                  </span>
                  <span class="stamp-caption">
                    <span class="stamp-head">
                      <span class="stamp-title">${typo(p.title)}</span>
                      <span class="stamp-meta">${p.pinned ? `<span class="stamp-pin" role="img" aria-label="Pinned" title="Pinned">${PIN_ICON}</span>` : ""}<time class="post-date" datetime="${p.date}">${shortDate(p.date)}</time></span>
                    </span>
                  </span>
                </a>
              </li>`)
    .join("\n              ");
}

export function renderHomeSection(posts) {
  if (!posts.length) return "";
  const pinned = posts.filter((p) => p.pinned);
  const recent = posts.filter((p) => !p.pinned).slice(0, RECENT_ON_HOME);
  return `
      <section id="writing" class="content-section" aria-labelledby="writing-heading">
        <div class="band section-head">
          <div class="main-col">
            <h2 id="writing-heading" class="section-title">Writing</h2>
          </div>
        </div>
        <div class="band">
          <div class="main-col">
            <ul class="stamps">
              ${stampItems([...pinned, ...recent], "writing/")}
            </ul>
            <p class="post-more"><a href="writing/">Find more writing <span aria-hidden="true">&rarr;</span></a></p>
          </div>
        </div>
      </section>
      `;
}

export function renderHomeNav(posts) {
  return posts.length ? `\n          <a href="writing/">Writing</a>\n          ` : "";
}

export function renderFeed(posts) {
  const items = posts.slice(0, 30).map((p) => {
    const url = `${SITE.url}/writing/${p.slug}/`;
    // Absolute URLs so links and images survive in feed readers.
    const html = renderArticle(p.body).html
      .replace(/(href|src)="(?!https?:|mailto:|#)([^"]*)"/g, (_, attr, path) => `${attr}="${new URL(path, url)}"`)
      .replace(/href="#/g, `href="${url}#`);
    return `    <item>
      <title>${escapeHtml(p.title)}</title>
      <link>${url}</link>
      <guid>${url}</guid>
      <pubDate>${new Date(`${p.date}T00:00:00Z`).toUTCString()}</pubDate>
      <description>${escapeHtml(p.description)}</description>
      <content:encoded><![CDATA[${html.replace(/]]>/g, "]]]]><![CDATA[>")}]]></content:encoded>
    </item>`;
  });
  return `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeHtml(SITE.title)}</title>
    <link>${SITE.url}/writing/</link>
    <description>${escapeHtml(SITE.description)}</description>
    <language>en</language>
    <atom:link href="${SITE.url}/writing/feed.xml" rel="self" type="application/rss+xml"/>
${items.join("\n")}
  </channel>
</rss>
`;
}

// ---------- Build ----------

function replaceBetween(html, name, content) {
  const re = new RegExp(`(<!-- ${name}:start -->)[\\s\\S]*?(<!-- ${name}:end -->)`);
  if (!re.test(html)) throw new Error(`index.html is missing the <!-- ${name}:start --> / <!-- ${name}:end --> markers`);
  return html.replace(re, (_, a, b) => a + content + b);
}

/**
 * Rebuild every generated file. `fs` is a tiny adapter so the same code runs in
 * Node and in the editor (File System Access API). Paths are relative to the site root.
 *   fs.list(dir) -> [file names]   fs.read(path) -> string|null
 *   fs.write(path, text)           fs.removeDir(path)
 */
// Served by GitHub Pages for any missing URL, so every path is root-absolute.
export function renderNotFoundPage() {
  const root = "/";
  return `${head({
    title: "Page not found — Mohamed Kamran",
    description: "This page doesn’t exist.",
    url: `${SITE.url}/`,
    root,
    extra: `\n    <meta name="robots" content="noindex">`,
  })}
  <body class="writing-page">
    ${scratchpadCanvas("flow")}
    <main class="sheet">
      <header class="band masthead">
        <div class="main-col">
          <p class="crumbs"><a href="${root}">Mohamed Kamran</a></p>
          <h1>Page not found</h1>
          <p class="subtitle">This page has moved, or it never existed.</p>
        </div>
      </header>

      <section class="content-section">
        <div class="band">
          <div class="main-col">
            <p class="post-more"><a href="${root}">Back to the homepage <span aria-hidden="true">&rarr;</span></a></p>
            <p class="post-more"><a href="${root}writing/">Read the writing <span aria-hidden="true">&rarr;</span></a></p>
          </div>
        </div>
      </section>

      ${siteFooter(root)}
    </main>
    ${scratchpadScripts(root)}
  </body>
</html>
`;
}

// Posts first published elsewhere (with a canonical URL) belong in that site's sitemap, not this one.
export function renderSitemap(posts) {
  const url = (loc, lastmod) => `  <url><loc>${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`;
  const own = posts.filter((p) => !p.canonical);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[
  url(`${SITE.url}/`),
  url(`${SITE.url}/writing/`, posts[0]?.date),
  ...own.map((p) => url(`${SITE.url}/writing/${p.slug}/`, p.date)),
].join("\n")}
</urlset>
`;
}

export async function buildSite(fs) {
  const names = (await fs.list("writing/content")).filter((n) => n.endsWith(".md") && !n.startsWith("_"));
  const all = [];
  for (const name of names) {
    const post = parsePost(await fs.read(`writing/content/${name}`), name.replace(/\.md$/, ""));
    post.slug = slugify(name.replace(/\.md$/, "")) || post.slug; // the file name is the URL
    if (["content", "editor"].includes(post.slug)) post.slug += "-post";
    all.push(post);
  }
  const posts = all.filter((p) => !p.draft).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.title.localeCompare(b.title)));

  // Remove pages for posts that were deleted, renamed or turned back into drafts.
  const previous = JSON.parse((await fs.read("writing/posts.json")) || "[]");
  const live = new Set(posts.map((p) => p.slug));
  for (const old of previous) {
    if (/^[a-z0-9-]+$/.test(old.slug || "") && !live.has(old.slug) && !["content", "editor"].includes(old.slug)) {
      await fs.removeDir(`writing/${old.slug}`);
    }
  }

  for (let i = 0; i < posts.length; i++) {
    await fs.write(`writing/${posts[i].slug}/index.html`, renderPostPage(posts[i], { next: posts[i - 1], prev: posts[i + 1] }));
  }
  await fs.write("writing/index.html", renderIndexPage(posts));
  await fs.write("writing/feed.xml", renderFeed(posts));
  await fs.write("sitemap.xml", renderSitemap(posts));
  await fs.write("404.html", renderNotFoundPage());
  await fs.write(
    "writing/posts.json",
    JSON.stringify(posts.map(({ slug, title, date, description, minutes }) => ({ slug, title, date, description, minutes })), null, 2) + "\n",
  );

  let home = await fs.read("index.html");
  home = replaceBetween(home, "writing-nav", renderHomeNav(posts));
  home = replaceBetween(home, "writing", renderHomeSection(posts));
  await fs.write("index.html", home);

  return { published: posts.length, drafts: all.length - posts.length };
}
