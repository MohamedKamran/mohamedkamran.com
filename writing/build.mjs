#!/usr/bin/env node
// Rebuild the writing section: node writing/build.mjs
import { readFile, writeFile, readdir, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSite } from "./lib.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const fs = {
  async list(dir) {
    try { return await readdir(join(root, dir)); } catch { return []; }
  },
  async read(path) {
    try { return await readFile(join(root, path), "utf8"); } catch { return null; }
  },
  async write(path, text) {
    const full = join(root, path);
    await mkdir(dirname(full), { recursive: true });
    if ((await this.read(path)) !== text) await writeFile(full, text);
  },
  async removeDir(path) {
    await rm(join(root, path), { recursive: true, force: true });
  },
};

const { published, drafts } = await buildSite(fs);
console.log(`Built ${published} post${published === 1 ? "" : "s"}${drafts ? ` (${drafts} draft${drafts === 1 ? "" : "s"} skipped)` : ""}.`);
