#!/usr/bin/env node
// Checksums of the package.
//
//   node tools/checksums.mjs --write [--root <package root>]   create CHECKSUMS.sha256
//   node tools/checksums.mjs --check [--root <package root>]   verify it; exit 1 on any difference
//
// CHECKSUMS.sha256 lists every file of the package except itself, results/ and report/, sorted by path (code-unit order), one
// "<sha256>  <path>" line each, paths with forward slashes. Not listed: the file itself, results/ (run
// output, not part of the package), node_modules/, .git/ and .DS_Store files.
// The package digest is the sha256 of the CHECKSUMS.sha256 file; both commands print it.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const CHECKSUM_FILE = "CHECKSUMS.sha256";
const SKIP_DIRS = new Set(["results", "report", "node_modules", ".git"]);
const sha256 = (data) => createHash("sha256").update(data).digest("hex");

export function packageFiles(root) {
  const out = [];
  const walk = (dir, rel) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name), r = rel ? `${rel}/${name}` : name;
      if (statSync(p).isDirectory()) { if (!(rel === "" && SKIP_DIRS.has(name)) && name !== ".git" && name !== "node_modules") walk(p, r); }
      else if (r !== CHECKSUM_FILE && name !== ".DS_Store") out.push(r);
    }
  };
  walk(root, "");
  return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export function checksumText(root) {
  return packageFiles(root).map((f) => `${sha256(readFileSync(join(root, f)))}  ${f}`).join("\n") + "\n";
}

export function checkPackage(root) {
  const path = join(root, CHECKSUM_FILE);
  if (!existsSync(path)) return { ok: false, digest: null, missing: [], changed: [], unlisted: [], error: `${CHECKSUM_FILE} not found` };
  const text = readFileSync(path, "utf8");
  const listed = new Map();
  for (const line of text.split("\n")) { const m = /^([0-9a-f]{64}) {2}(.+)$/.exec(line); if (m) listed.set(m[2], m[1]); }
  const now = new Map(packageFiles(root).map((f) => [f, sha256(readFileSync(join(root, f)))]));
  const missing = [...listed.keys()].filter((f) => !now.has(f));
  const changed = [...listed.keys()].filter((f) => now.has(f) && now.get(f) !== listed.get(f));
  const unlisted = [...now.keys()].filter((f) => !listed.has(f));
  return { ok: !missing.length && !changed.length && !unlisted.length, digest: sha256(text), files: listed.size, missing, changed, unlisted };
}

function cli(argv) {
  const usage = "usage: node tools/checksums.mjs --write | --check [--root <package root>] [--json]";
  const rootAt = argv.indexOf("--root");
  const root = resolve(rootAt >= 0 && argv[rootAt + 1] ? argv[rootAt + 1] : join(dirname(fileURLToPath(import.meta.url)), ".."));
  const json = argv.includes("--json");
  if (argv.includes("--write")) {
    const text = checksumText(root);
    writeFileSync(join(root, CHECKSUM_FILE), text);
    const out = { files: text.split("\n").length - 1, digest: sha256(text) };
    console.log(json ? JSON.stringify(out) : `${out.files} files listed in ${CHECKSUM_FILE}\npackage digest (sha256 of ${CHECKSUM_FILE}): ${out.digest}`);
    return;
  }
  if (argv.includes("--check")) {
    const r = checkPackage(root);
    if (json) console.log(JSON.stringify(r, null, 2));
    else {
      if (r.error) console.log(r.error);
      for (const f of r.changed || []) console.log(`changed   ${f}`);
      for (const f of r.missing || []) console.log(`missing   ${f}`);
      for (const f of r.unlisted || []) console.log(`unlisted  ${f}`);
      if (r.digest) console.log(`${r.ok ? "ok" : "FAILED"}: ${r.files} files listed\npackage digest (sha256 of ${CHECKSUM_FILE}): ${r.digest}`);
    }
    process.exit(r.ok ? 0 : 1);
  }
  console.error(usage);
  process.exit(2);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) cli(process.argv.slice(2));
