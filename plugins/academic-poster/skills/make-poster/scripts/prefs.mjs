// The person's poster settings, kept on their own computer so the next poster can start from them.
// Part of the academic-poster plugin.
//
//   node prefs.mjs show                 print the saved settings (or say there are none)
//   node prefs.mjs save [--colour #hex] [--accent #hex] [--size A0-portrait] [--reference file]
//                       [--logo file]... [--author "Name"] [--affiliation "Place"] [--venue "..."]
//                                       add or replace those settings; the rest stay as they were
//   node prefs.mjs forget [setting]         remove one setting, or the whole file
//   node prefs.mjs path                 print where the file is
//
// Save only what the person agreed to save. The file stays on this computer: it is never put in a poster's
// folder, a repository or a request to any service.
//
// Location: on Windows <home>\AppData\Roaming\academic-poster\style.json, elsewhere
// ~/.config/academic-poster/style.json; --file <path> uses another file (for tests).
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { homedir, platform } from "node:os";

const argv = process.argv.slice(2);
const fileAt = argv.indexOf("--file");
const file = fileAt >= 0 ? resolve(argv.splice(fileAt, 2)[1])
  : platform() === "win32" ? join(homedir(), "AppData", "Roaming", "academic-poster", "style.json")
    : join(homedir(), ".config", "academic-poster", "style.json");
const SIZES = ["A0-portrait", "A0-landscape", "A1-portrait", "A1-landscape"];
const HEX = /^#[0-9a-f]{6}$/i;

const [cmd = "show", ...rest] = argv;
const read = () => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; } };

if (cmd === "path") { console.log(file); process.exit(0); }

if (cmd === "show") {
  const p = read();
  if (!p) { console.log("no saved settings"); process.exit(0); }
  // Files saved earlier may have moved; say so rather than hand on a dead path.
  for (const k of ["reference"]) if (p[k] && !existsSync(p[k])) p[k] += " (missing: ask for it again)";
  if (p.logos) p.logos = p.logos.map((l) => (existsSync(l) ? l : `${l} (missing)`));
  console.log(JSON.stringify(p, null, 2));
  process.exit(0);
}

if (cmd === "forget") {
  if (!rest[0]) { rmSync(file, { force: true }); console.log(`removed ${file}`); process.exit(0); }
  const p = read() || {}; delete p[rest[0] === "logo" ? "logos" : rest[0]];
  writeFileSync(file, JSON.stringify(p, null, 2) + "\n"); console.log(`removed "${rest[0]}" from ${file}`); process.exit(0);
}

if (cmd === "save") {
  const p = read() || {};
  for (let i = 0; i < rest.length; i++) {
    const field = rest[i].replace(/^--/, ""), val = rest[++i];
    if (val === undefined) { console.error(`--${field} needs a value`); process.exit(2); }
    if (field === "colour" || field === "color" || field === "accent") {
      if (!HEX.test(val)) { console.error(`--${field} takes a colour like #1a5c38`); process.exit(2); }
      p[field === "accent" ? "accent" : "colour"] = val.toLowerCase();
    } else if (field === "size") {
      if (!SIZES.includes(val) && !/^\d+(\.\d+)?x\d+(\.\d+)?(in|cm|mm)$/i.test(val)) { console.error(`--size is one of ${SIZES.join(", ")}, or width x height with a unit (48x36in, 140x90cm)`); process.exit(2); }
      p.size = val;
    } else if (field === "reference") {
      if (!existsSync(val)) { console.error(`no such file: ${val}`); process.exit(2); }
      p.reference = resolve(val);
    } else if (field === "logo") {
      if (!existsSync(val)) { console.error(`no such file: ${val}`); process.exit(2); }
      p.logos = [...new Set([...(p.logos || []), resolve(val)])];
    } else if (["author", "affiliation", "venue"].includes(field)) p[field] = val;
    else { console.error(`unknown setting --${field}`); process.exit(2); }
  }
  p.saved = new Date().toISOString().slice(0, 10);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(p, null, 2) + "\n");
  console.log(`saved to ${file}\n${JSON.stringify(p, null, 2)}`);
  process.exit(0);
}

console.error("usage: node prefs.mjs show | save [--colour #hex] [--size ...] [--reference file] [--logo file] [--author ...] [--affiliation ...] | forget [setting] | path");
process.exit(2);
