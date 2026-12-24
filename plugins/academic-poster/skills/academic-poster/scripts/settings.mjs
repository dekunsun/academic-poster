// Saved poster settings, so the next poster starts with the same board, colour and names.
// Stored only on this computer; nothing is sent anywhere.
//
//   node settings.mjs show [--json]
//   node settings.mjs save [--size A1-portrait] [--style editorial] [--colour #102a5c] [--accent #e8b33a] [--masthead band|plain|split]
//                          [--logo path] [--reference path] [--author "Name"] [--affiliation "Lab"]
//   node settings.mjs forget [--field colour]  (no --field forgets everything)
//   node settings.mjs path
//
// Exit: 0 ok · 2 usage error
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs, parseBoard, namesOf, HOME } from "./lib.mjs";

const USAGE = "usage: node settings.mjs show|save|forget|path [--size --style --colour --accent --masthead --logo --reference --author --affiliation] [--field f] [--file path] [--json]";
const FIELDS = ["size", "style", "colour", "accent", "masthead", "logo", "reference", "author", "affiliation"];
const args = parseArgs(process.argv.slice(2), [...FIELDS, "color", "field", "file"]);
const cmd = args.positional[0];

export function settingsPath() {
  if (args.get("file")) return resolve(args.get("file"));
  if (!HOME) { console.error("This account has no home folder, so there is no default settings file: name one with --file."); process.exit(2); }
  const base = process.platform === "win32" ? join(HOME, "AppData", "Roaming") : join(HOME, ".config");
  return join(base, "academic-poster", "style.json");
}
const file = settingsPath();
const load = () => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return {}; } };
const fail = (msg) => { console.error(msg); process.exit(2); };
const hex = (v, k) => { const m = String(v).trim().match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/i); if (!m) fail(`--${k} must be a hex colour such as #102a5c`); return "#" + m[1].toLowerCase(); };

if (args.has("help")) { console.log(USAGE); process.exit(0); }
if (!cmd) { console.error(USAGE); process.exit(2); }

if (cmd === "path") { console.log(file); process.exit(0); }

if (cmd === "show") {
  const s = load();
  const stale = ["logo", "reference"].filter((k) => s[k] && !existsSync(s[k]));
  if (args.has("json")) { console.log(JSON.stringify({ file, saved: namesOf(s).length > 0, settings: s, missingFiles: stale }, null, 2)); process.exit(0); }
  if (!namesOf(s).length) { console.log(`No saved settings (${file}).`); process.exit(0); }
  console.log(`Saved settings (${file}):`);
  for (const k of FIELDS) if (s[k] != null) console.log(`  ${k}: ${s[k]}${stale.includes(k) ? "  (file not found)" : ""}`);
  if (s.updated) console.log(`  updated: ${s.updated}`);
  process.exit(0);
}

if (cmd === "save") {
  const s = load(), add = {};
  if (args.get("color") && !args.get("colour")) args.values.colour = args.get("color");
  for (const k of FIELDS) if (args.get(k) != null) add[k] = String(args.get(k)).trim();
  if (!namesOf(add).length) fail("save needs at least one of: " + FIELDS.map((k) => "--" + k).join(" "));
  if (add.size && !parseBoard(add.size)) fail(`--size ${add.size} is not a board: use A0/A1/A2-portrait|landscape or WxH with mm, cm or in`);
  if (add.colour) add.colour = hex(add.colour, "colour");
  if (add.accent) add.accent = hex(add.accent, "accent");
  if (add.masthead && !["band", "plain", "split", "centered"].includes(add.masthead)) fail("--masthead must be band, plain, split or centered");
  if (add.style && !["classic", "editorial", "bold", "minimal", "scholarly", "split"].includes(add.style)) fail("--style must be classic, editorial, bold, minimal, scholarly or split");
  for (const k of ["logo", "reference"]) if (add[k]) { add[k] = resolve(add[k]); if (!existsSync(add[k])) fail(`--${k}: ${add[k]} not found`); }
  const next = { ...s, ...add, updated: new Date().toISOString().slice(0, 10) };
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(next, null, 2) + "\n");
  console.log(`Saved ${namesOf(add).join(", ")} to ${file}`);
  process.exit(0);
}

if (cmd === "forget") {
  const field = args.get("field");
  if (!field) { rmSync(file, { force: true }); console.log(`Forgot all settings (${file} removed).`); process.exit(0); }
  if (!FIELDS.includes(field)) fail(`--field must be one of ${FIELDS.join(", ")}`);
  const s = load();
  delete s[field];
  writeFileSync(file, JSON.stringify(s, null, 2) + "\n");
  console.log(`Forgot ${field}.`);
  process.exit(0);
}

fail(USAGE);
