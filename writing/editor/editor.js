import { parsePost, serializePost, renderPostPage, buildSite, slugify, today } from "../lib.js";

// ---------- Elements & state ----------

const $ = (id) => document.getElementById(id);
const el = {
  workspace: $("workspace"),
  writePane: $("write-pane"),
  title: $("title"),
  description: $("description"),
  date: $("date"),
  slug: $("slug"),
  draft: $("draft"),
  body: $("body"),
  count: $("count"),
  preview: $("preview"),
  picker: $("picker"),
  status: $("status"),
  save: $("save"),
  connect: $("connect"),
  newBtn: $("new"),
  del: $("delete"),
  modes: document.querySelectorAll(".modes button"),
};

const STORE_KEY = "writing-editor:doc";
const MODE_KEY = "writing-editor:mode";
const hasFS = typeof window.showDirectoryPicker === "function";

const blankDoc = () => ({
  title: "", description: "", date: today(), slug: "", slugTouched: false, draft: false, body: "", file: null,
  extra: {}, // front matter the form doesn't show (e.g. canonical), preserved on save
});

let doc = blankDoc();
let savedText = null; // what's on disk for doc.file, as serialized; null = never saved
let fs = null; // adapter over the connected site folder
let pendingHandle = null; // remembered folder that needs permission again
let busy = false;
let statusTimer = null;

// ---------- Local autosave ----------

try {
  const stored = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
  if (stored?.doc) {
    doc = { ...blankDoc(), ...stored.doc };
    savedText = stored.savedText ?? null;
  }
} catch {}

let persistTimer = null;
function persist() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ doc, savedText })); } catch {}
  }, 250);
}

// ---------- Form <-> doc ----------

function cleanSlug(value) {
  const v = String(value || "").trim();
  return v.startsWith("_") ? "_" + slugify(v.slice(1)) : slugify(v);
}

function fillForm() {
  el.title.value = doc.title;
  el.description.value = doc.description;
  el.date.value = doc.date;
  el.slug.value = doc.slug;
  el.draft.checked = doc.draft;
  el.body.value = doc.body;
  [el.title, el.description, el.body].forEach(autosize);
  afterChange({ persist: false });
}

function readForm() {
  doc.title = el.title.value.replace(/\n/g, " ");
  doc.description = el.description.value.replace(/\n/g, " ");
  doc.date = el.date.value || today();
  doc.draft = el.draft.checked;
  doc.body = el.body.value;
  if (!doc.slugTouched) {
    doc.slug = slugify(doc.title);
    el.slug.value = doc.slug;
  }
}

const currentText = () => serializePost(doc);
const isDirty = () =>
  savedText === null ? Boolean(doc.title.trim() || doc.body.trim() || doc.description.trim()) : currentText() !== savedText;

function afterChange({ persist: save = true } = {}) {
  const post = parsePost(currentText(), doc.slug);
  el.count.textContent = post.words
    ? `${post.words.toLocaleString()} word${post.words === 1 ? "" : "s"} · ${post.minutes} min`
    : "";
  updateButtons();
  showIdleStatus();
  schedulePreview();
  if (save) persist();
}

function autosize(textarea) {
  const top = el.writePane.scrollTop;
  textarea.style.height = "auto";
  textarea.style.height = `${textarea.scrollHeight}px`;
  el.writePane.scrollTop = top;
}

for (const field of [el.title, el.description, el.body]) {
  field.addEventListener("input", () => {
    autosize(field);
    readForm();
    afterChange();
  });
}

// Title and description are single lines: Enter moves on instead of breaking.
el.title.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    el.description.focus();
  }
});
el.description.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    el.body.focus();
    el.body.setSelectionRange(0, 0);
  }
});

for (const field of [el.date, el.draft]) {
  field.addEventListener("change", () => {
    readForm();
    afterChange();
  });
}

el.slug.addEventListener("input", () => {
  doc.slugTouched = el.slug.value.trim() !== "";
  doc.slug = cleanSlug(el.slug.value);
  afterChange();
});
el.slug.addEventListener("blur", () => {
  if (!doc.slugTouched) readForm();
  el.slug.value = doc.slug;
});

window.addEventListener("resize", () => [el.title, el.description, el.body].forEach(autosize));

// ---------- Editing helpers (keep native undo via insertText) ----------

function insert(text, start, end, selectFrom = null, selectTo = null) {
  const t = el.body;
  t.focus();
  t.setSelectionRange(start, end);
  const ok = text ? document.execCommand("insertText", false, text) : start === end || document.execCommand("delete");
  if (!ok) {
    t.setRangeText(text, start, end, "end");
    t.dispatchEvent(new Event("input", { bubbles: true }));
  }
  if (selectFrom !== null) t.setSelectionRange(selectFrom, selectTo ?? selectFrom);
}

function wrap(before, after = before) {
  const t = el.body;
  const { selectionStart: s, selectionEnd: e, value } = t;
  const sel = value.slice(s, e);
  if (value.slice(s - before.length, s) === before && value.slice(e, e + after.length) === after) {
    insert(sel, s - before.length, e + after.length, s - before.length, e - before.length);
  } else {
    insert(before + sel + after, s, e, s + before.length, e + before.length);
  }
}

function link() {
  const t = el.body;
  const { selectionStart: s, selectionEnd: e, value } = t;
  const sel = value.slice(s, e);
  if (/^https?:\/\/\S+$/.test(sel)) {
    insert(`[](${sel})`, s, e, s + 1);
  } else {
    const text = sel || "link text";
    const urlStart = s + text.length + 3;
    insert(`[${text}](https://)`, s, e, urlStart, urlStart + 8);
  }
}

// Carry list markers and quotes onto the next line; an empty item ends the list.
el.body.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
  const t = el.body;
  const { selectionStart: s, selectionEnd: end, value } = t;
  if (s !== end) return;
  const lineStart = value.lastIndexOf("\n", s - 1) + 1;
  const line = value.slice(lineStart, s);
  const m = line.match(/^(\s*)([-*+]|(\d+)[.)]|>)\s+/);
  if (!m) return;
  e.preventDefault();
  if (line.trim() === m[0].trim()) {
    insert("", lineStart, s);
    return;
  }
  const marker = m[3] ? `${Number(m[3]) + 1}${m[2].slice(-1)}` : m[2];
  insert(`\n${m[1]}${marker} `, s, s);
});

// ---------- Preview ----------

const previewBase = new URL("../preview/", location.href).href;
let previewReady = false;
let previewLoading = false;
let previewTimer = null;

function previewPost() {
  const post = parsePost(currentText(), doc.slug);
  post.slug = doc.slug || "untitled";
  if (!doc.title.trim()) post.title = "Untitled";
  return post;
}

function schedulePreview() {
  if (el.workspace.dataset.mode === "write" && previewReady) return;
  clearTimeout(previewTimer);
  previewTimer = setTimeout(renderPreview, previewReady ? 90 : 0);
}

function renderPreview() {
  const html = renderPostPage(previewPost());
  const d = el.preview.contentDocument;
  const main = previewReady && d && d.querySelector("main");
  if (main) {
    // Swap only the page body so the preview keeps its scroll position and fonts.
    const next = new DOMParser().parseFromString(html, "text/html");
    main.replaceWith(d.importNode(next.querySelector("main"), true));
    return;
  }
  if (previewLoading) return; // onPreviewLoad renders the latest text
  previewReady = false;
  previewLoading = true;
  el.preview.addEventListener("load", onPreviewLoad, { once: true });
  el.preview.srcdoc = html.replace("<head>", `<head>\n    <base href="${previewBase}" target="_blank">`);
}

function onPreviewLoad() {
  previewLoading = false;
  previewReady = true;
  const d = el.preview.contentDocument;
  // In-page links (footnotes) scroll inside the preview instead of opening a tab.
  d.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a) return;
    const href = a.getAttribute("href");
    if (href.startsWith("#")) {
      e.preventDefault();
      d.getElementById(href.slice(1))?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  });
  renderPreview(); // catch up with anything typed while it loaded
}

// Keep the preview roughly level with the editor while scrolling in split view.
el.writePane.addEventListener("scroll", () => {
  if (el.workspace.dataset.mode !== "split" || !previewReady) return;
  const p = el.writePane;
  const ratio = p.scrollTop / Math.max(1, p.scrollHeight - p.clientHeight);
  const s = el.preview.contentDocument?.scrollingElement;
  if (s) s.scrollTop = ratio * (s.scrollHeight - s.clientHeight);
}, { passive: true });

// ---------- View modes ----------

function setMode(mode) {
  el.workspace.dataset.mode = mode;
  for (const b of el.modes) b.setAttribute("aria-selected", String(b.dataset.mode === mode));
  try { localStorage.setItem(MODE_KEY, mode); } catch {}
  if (mode !== "write") schedulePreview();
  if (mode !== "preview") requestAnimationFrame(() => [el.title, el.description, el.body].forEach(autosize));
}

function cycleMode() {
  const narrow = matchMedia("(max-width: 900px)").matches;
  const order = narrow ? ["write", "preview"] : ["split", "write", "preview"];
  const i = order.indexOf(el.workspace.dataset.mode);
  setMode(order[(i + 1) % order.length]);
}

for (const b of el.modes) b.addEventListener("click", () => setMode(b.dataset.mode));

// ---------- Status & buttons ----------

function setStatus(text, tone = "", sticky = false) {
  clearTimeout(statusTimer);
  el.status.textContent = text;
  el.status.className = `status${tone ? ` is-${tone}` : ""}`;
  if (!sticky) statusTimer = setTimeout(() => { statusTimer = null; showIdleStatus(true); }, 4000);
}

function showIdleStatus(force = false) {
  if (statusTimer && !force) return;
  statusTimer = null;
  let text;
  if (!fs) text = hasFS ? "Autosaved in this browser · connect your site folder to publish" : "Autosaved in this browser";
  else if (isDirty()) text = doc.file ? "Unsaved changes" : "New post · not saved yet";
  else text = doc.file ? `Saved · writing/content/${doc.file}` : "";
  el.status.textContent = text;
  el.status.className = "status";
}

function updateButtons() {
  el.save.disabled = busy;
  el.save.textContent = !hasFS ? "Download .md" : doc.draft || doc.slug.startsWith("_") ? "Save draft" : "Publish";
  el.connect.hidden = !hasFS || Boolean(fs);
  el.connect.textContent = pendingHandle ? `Reconnect “${pendingHandle.name}”` : "Connect folder";
  el.del.hidden = !(fs && doc.file);
}

// ---------- Site folder (File System Access API) ----------

function makeFs(root) {
  const split = (path) => {
    const parts = path.split("/").filter(Boolean);
    return [parts.slice(0, -1), parts[parts.length - 1]];
  };
  async function dirAt(segments, create) {
    let d = root;
    for (const seg of segments) d = await d.getDirectoryHandle(seg, { create });
    return d;
  }
  return {
    name: root.name,
    async list(dir) {
      try {
        const d = await dirAt(dir.split("/").filter(Boolean), false);
        const names = [];
        for await (const [name, handle] of d.entries()) if (handle.kind === "file") names.push(name);
        return names;
      } catch {
        return [];
      }
    },
    async read(path) {
      try {
        const [dirs, name] = split(path);
        const file = await (await (await dirAt(dirs, false)).getFileHandle(name)).getFile();
        return await file.text();
      } catch {
        return null;
      }
    },
    async write(path, text) {
      if ((await this.read(path)) === text) return;
      const [dirs, name] = split(path);
      const handle = await (await dirAt(dirs, true)).getFileHandle(name, { create: true });
      const out = await handle.createWritable();
      await out.write(text);
      await out.close();
    },
    async remove(path, recursive = false) {
      try {
        const [dirs, name] = split(path);
        await (await dirAt(dirs, false)).removeEntry(name, { recursive });
      } catch {}
    },
    removeDir(path) {
      return this.remove(path, true);
    },
  };
}

function idb(mode, fn) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("writing-editor", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("kv");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("kv", mode);
      const req = fn(tx.objectStore("kv"));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
    };
  });
}

async function useFolder(handle) {
  const candidate = makeFs(handle);
  const home = await candidate.read("index.html");
  if (!home || !home.includes("<!-- writing:start -->")) {
    setStatus("That isn’t the site folder. Pick the folder with index.html and writing/ in it.", "error");
    return false;
  }
  fs = candidate;
  pendingHandle = null;
  try { await idb("readwrite", (s) => s.put(handle, "root")); } catch {}
  await refreshPicker();
  updateButtons();
  return true;
}

async function connect() {
  if (!hasFS) return false;
  try {
    let handle = pendingHandle;
    if (handle && (await handle.requestPermission({ mode: "readwrite" })) !== "granted") handle = null;
    if (!handle) handle = await window.showDirectoryPicker({ id: "mk-site", mode: "readwrite" });
    if (await useFolder(handle)) {
      setStatus(`Connected to “${handle.name}”`, "good");
      return true;
    }
  } catch (e) {
    if (e.name !== "AbortError") setStatus(e.message, "error");
  }
  return false;
}

async function restoreFolder() {
  if (!hasFS) return;
  try {
    const handle = await idb("readonly", (s) => s.get("root"));
    if (!handle) return;
    if ((await handle.queryPermission({ mode: "readwrite" })) === "granted") await useFolder(handle);
    else pendingHandle = handle;
  } catch {}
  updateButtons();
  showIdleStatus(true);
}

async function refreshPicker() {
  if (!fs) return;
  const names = (await fs.list("writing/content")).filter((n) => n.endsWith(".md"));
  const entries = [];
  for (const name of names) {
    const post = parsePost((await fs.read(`writing/content/${name}`)) || "", name.slice(0, -3));
    entries.push({ name, post });
  }
  entries.sort((a, b) => (a.post.date < b.post.date ? 1 : a.post.date > b.post.date ? -1 : a.name.localeCompare(b.name)));

  const options = [new Option("New post", "")];
  for (const { name, post } of entries) {
    const unpublished = post.draft || name.startsWith("_");
    options.push(new Option(`${post.title}${unpublished ? " · draft" : ""}`, name));
  }
  el.picker.replaceChildren(...options);
  el.picker.value = doc.file || "";
  el.picker.disabled = false;
}

el.picker.addEventListener("change", async () => {
  const name = el.picker.value;
  if (name === (doc.file || "")) return;
  if (isDirty() && !confirm("You have unsaved changes. Discard them?")) {
    el.picker.value = doc.file || "";
    return;
  }
  if (!name) return newDoc();
  const text = await fs.read(`writing/content/${name}`);
  if (text === null) {
    setStatus("That file is gone. Refreshing the list.", "error");
    return refreshPicker();
  }
  const post = parsePost(text, name.slice(0, -3));
  doc = {
    title: /^title\s*:/m.test(text) ? post.title : "",
    description: post.description,
    date: post.date,
    slug: name.slice(0, -3),
    slugTouched: true,
    draft: post.draft,
    body: post.body.replace(/^\n+/, ""),
    file: name,
    extra: post.extra,
  };
  savedText = currentText();
  fillForm();
  persist();
  el.writePane.scrollTop = 0;
});

// ---------- Commands ----------

function newDoc() {
  doc = blankDoc();
  savedText = null;
  fillForm();
  persist();
  if (fs) el.picker.value = "";
  el.title.focus();
}

el.newBtn.addEventListener("click", () => {
  if (isDirty() && !confirm("You have unsaved changes. Discard them?")) return;
  newDoc();
});

function download() {
  const name = `${doc.slug || "untitled"}.md`;
  const url = URL.createObjectURL(new Blob([currentText()], { type: "text/markdown" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setStatus(`Downloaded ${name}. Put it in writing/content/, then run: node writing/build.mjs`, "good", true);
}

async function save() {
  if (busy) return;
  readForm();
  if (!doc.title.trim()) {
    setStatus("Give it a title first.", "error");
    el.title.focus();
    return;
  }
  if (!doc.slug) doc.slug = slugify(doc.title) || "untitled";
  if (!hasFS) return download();
  if (!fs && !(await connect())) return;

  const name = `${doc.slug}.md`;
  const path = `writing/content/${name}`;
  const text = currentText();
  busy = true;
  updateButtons();
  setStatus(doc.draft ? "Saving…" : "Publishing…", "", true);
  try {
    if (name !== doc.file && (await fs.read(path)) !== null && !confirm(`${path} already exists. Replace it?`)) {
      showIdleStatus(true);
      return;
    }
    await fs.write(path, text);
    if (doc.file && doc.file !== name) await fs.remove(`writing/content/${doc.file}`);
    doc.file = name;
    doc.slugTouched = true;
    savedText = text;
    persist();
    const { published } = await buildSite(fs);
    await refreshPicker();
    const live = !doc.draft && !name.startsWith("_");
    setStatus(
      live
        ? `Published · /writing/${slugify(doc.slug)}/ · ${published} post${published === 1 ? "" : "s"} live`
        : "Draft saved · not on the site",
      "good",
    );
  } catch (e) {
    setStatus(`Couldn’t save: ${e.message}`, "error", true);
  } finally {
    busy = false;
    updateButtons();
  }
}

async function remove() {
  if (!fs || !doc.file) return;
  if (!confirm(`Delete “${doc.title || doc.file}”? This removes writing/content/${doc.file} and its page.`)) return;
  try {
    await fs.remove(`writing/content/${doc.file}`);
    await buildSite(fs);
    newDoc();
    await refreshPicker();
    setStatus("Deleted", "good");
  } catch (e) {
    setStatus(`Couldn’t delete: ${e.message}`, "error", true);
  }
}

el.save.addEventListener("click", save);
el.connect.addEventListener("click", connect);
el.del.addEventListener("click", remove);

document.addEventListener("keydown", (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === "s") {
    e.preventDefault();
    save();
  } else if (key === "\\") {
    e.preventDefault();
    cycleMode();
  } else if (document.activeElement === el.body && !e.shiftKey) {
    if (key === "b") { e.preventDefault(); wrap("**"); }
    else if (key === "i") { e.preventDefault(); wrap("*"); }
    else if (key === "k") { e.preventDefault(); link(); }
  }
});

// ---------- Start ----------

const storedMode = (() => { try { return localStorage.getItem(MODE_KEY); } catch { return null; } })();
const narrow = matchMedia("(max-width: 900px)").matches;
setMode(storedMode && !(narrow && storedMode === "split") ? storedMode : narrow ? "write" : "split");
fillForm();
renderPreview();
restoreFolder();
(doc.title ? el.body : el.title).focus();
