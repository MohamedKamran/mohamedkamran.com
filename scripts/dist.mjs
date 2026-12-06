#!/usr/bin/env node
// Assemble the deployable site in dist/: node scripts/dist.mjs (run writing/build.mjs first).
//
// - Copies only public files: no Markdown sources, editor, or build code.
// - Fingerprints local CSS and JS links (site.css -> site.css?v=<hash>) so a deploy
//   reaches visitors on their next page load, despite GitHub Pages' fixed 10-minute cache.
// - Fails if any page links to a local file that isn't in the build.
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

const PUBLIC = [
  "index.html",
  "404.html",
  "robots.txt",
  "sitemap.xml",
  "favicon.svg",
  "site.css",
  "highlight.js",
  "scratchpad.js",
  "scratchpad",
  "fonts",
  "writing",
];

const PRIVATE = new Set([
  "writing/content",
  "writing/editor",
  "writing/lib.js",
  "writing/build.mjs",
  "writing/posts.json",
]);

const toPosix = (path) => path.split(sep).join("/");

async function walk(dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(path)));
    else files.push(path);
  }
  return files;
}

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

// ---------- Copy ----------

await rm(dist, { recursive: true, force: true });
await mkdir(dist);

for (const name of PUBLIC) {
  await cp(join(root, name), join(dist, name), {
    recursive: true,
    filter: (src) => {
      const rel = toPosix(relative(root, src));
      return !rel.split("/").some((part) => part.startsWith(".")) && !PRIVATE.has(rel);
    },
  });
}

// ---------- Fingerprint assets and check links ----------

const hashes = new Map();
async function fingerprint(file) {
  if (!hashes.has(file)) {
    hashes.set(file, createHash("sha256").update(await readFile(file)).digest("hex").slice(0, 10));
  }
  return hashes.get(file);
}

// Where a local href/src points inside dist/, or null for external links and anchors.
function resolveLocal(page, url) {
  if (/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(url)) return null;
  const path = decodeURIComponent(url.split(/[?#]/)[0]);
  if (!path) return null;
  const target = path.startsWith("/") ? join(dist, path) : join(dirname(page), path);
  return path.endsWith("/") ? join(target, "index.html") : target;
}

const LINK = /(\s(?:href|src)=")([^"]+)(")/g;
const isAsset = (path) => /\.(css|js)$/.test(path);
const pages = (await walk(dist)).filter((file) => file.endsWith(".html"));
const missing = [];

for (const page of pages) {
  const html = await readFile(page, "utf8");

  for (const [, , url] of html.matchAll(LINK)) {
    const target = resolveLocal(page, url);
    if (!target) continue;
    if (!(await exists(target))) missing.push(`${toPosix(relative(dist, page))} -> ${url}`);
    else if (isAsset(target)) await fingerprint(target);
  }

  const out = html.replace(LINK, (match, before, url, after) => {
    const target = resolveLocal(page, url);
    if (!target || !hashes.has(target) || url.includes("?")) return match;
    return `${before}${url}?v=${hashes.get(target)}${after}`;
  });
  await writeFile(page, out);
}

if (missing.length) {
  console.error(`Broken local links:\n  ${[...new Set(missing)].join("\n  ")}`);
  process.exit(1);
}

const files = await walk(dist);
const bytes = (await Promise.all(files.map((file) => stat(file)))).reduce((sum, s) => sum + s.size, 0);
console.log(`dist/: ${files.length} files, ${(bytes / 1024).toFixed(0)} KB, ${pages.length} pages checked.`);
