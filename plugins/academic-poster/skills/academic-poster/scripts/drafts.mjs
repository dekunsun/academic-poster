// Renders two or more drafts and puts them side by side, lettered A, B, C…, so the person can pick one.
// Writes <out> (an HTML page) and <out stem>.png (the same page as one image).
//
//   node drafts.mjs drafts/a.html drafts/b.html drafts/c.html [--out drafts/index.html]
//        [--layout auto|keep] [--require-distinct] [--chrome <path>] [--allow-unsandboxed] [--json]
//
// Without --layout, a draft that render.mjs has already laid out is shown as it is, and one that has not been
// is laid out now.
// --require-distinct fails when two drafts have the same grid and panel order: three recolours of
// one layout are not three drafts.
// Exit: 0 ok · 1 a draft failed a hard gate or drafts are not distinct · 2 usage error · 3 no browser
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { ADVICE_CHIPS, SCRIPT_DIR, galleryHtml, loadPlaywright, parseArgs, offline, launchBrowser } from "./lib.mjs";

const USAGE = "usage: node drafts.mjs <draft.html> <draft.html> [...] [--out drafts/index.html] [--layout auto|keep] [--require-distinct] [--json]";
const args = parseArgs(process.argv.slice(2), ["out", "layout", "chrome"]);
if (args.has("help")) { console.log(USAGE); process.exit(0); }
const drafts = args.positional.map((p) => resolve(p));
if (drafts.length < 2 || drafts.length > 6) { console.error(`${USAGE}\n(two to six drafts)`); process.exit(2); }
for (const d of drafts) if (!existsSync(d)) { console.error(`not found: ${d}`); process.exit(2); }
const layout = args.get("layout") || null;
if (layout && !["auto", "keep"].includes(layout)) { console.error("--layout must be auto or keep"); process.exit(2); }
const outHtml = resolve(args.get("out") || join(dirname(drafts[0]), "index.html"));
const outPng = outHtml.replace(/\.html?$/i, "") + ".png";
mkdirSync(dirname(outHtml), { recursive: true });

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const LETTERS = "ABCDEF";

const rows = drafts.map((file, i) => {
  const r = spawnSync(process.execPath, [join(SCRIPT_DIR, "render.mjs"), file, "--layout", layout || (/--rows\s*:/.test(readFileSync(file, "utf8")) ? "keep" : "auto"), "--no-pdf", "--draft", "--json", ...(args.has("allow-unsandboxed") ? ["--allow-unsandboxed"] : []), ...(args.get("chrome") ? ["--chrome", args.get("chrome")] : [])], { encoding: "utf8", maxBuffer: 1 << 26 });
  let rep = null;
  try { rep = JSON.parse(r.stdout); } catch {}
  if (r.status === 3 || (rep && rep.engine === "none")) { console.error("drafts.mjs needs a browser: install Playwright (npm i playwright) or Chrome."); process.exit(3); }
  if (!rep) return { letter: LETTERS[i], file, error: (r.stderr || "render failed").trim().split("\n").pop() };
  const failed = rep.checks.filter((c) => c.state === "FAIL");
  const advice = rep.checks.filter((c) => c.state === "ADVICE");
  return {
    letter: LETTERS[i], file, preview: rep.files.preview, skeleton: rep.skeleton, style: rep.style?.name || null,
    board: rep.board.name, layout: rep.layout, verdict: rep.verdict,
    failed: failed.map((c) => `${c.id}: ${c.detail}`), advice: advice.map((c) => c.id),
  };
});

// Same grid and same panel order means the same draft, whatever the colours.
const dupes = [];
for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++)
  if (rows[i].skeleton && rows[i].skeleton === rows[j].skeleton) dupes.push([rows[i].letter, rows[j].letter]);
const gridOf = (s) => (s || "").split("|")[0];

const cap = (w) => String(w || "").charAt(0).toUpperCase() + String(w || "").slice(1);
const firstPanel = (sk) => (sk || "").split("|")[1]?.split(">")[0] || "";
const html = galleryHtml({
  title: "Poster drafts",
  lead: `${rows.length} drafts on ${rows[0].board || ""}${dupes.length ? `. Same grid and panel order: ${dupes.map((d) => d.join(" and ")).join("; ")}` : ""}. Pick one by its letter, or mix them ("B's layout with C's title").`,
  cols: Math.min(3, rows.length),
  cards: rows.map((r) => ({
    letter: r.letter, name: `${cap(r.style || "draft")} · grid ${gridOf(r.skeleton) || "?"}`,
    desc: r.error ? r.error : firstPanel(r.skeleton) ? `Opens with "${firstPanel(r.skeleton)}".` : "",
    img: r.preview ? relative(dirname(outHtml), r.preview).split("\\").join("/") : null,
    chips: [{ text: r.board || "" }, r.error || r.failed?.length ? { text: r.error ? "did not render" : `${r.failed.length} check(s) fail`, tone: "bad" } : { text: "passes checks", tone: "ok" }, ...(r.advice || []).filter((a) => ADVICE_CHIPS[a]).map((a) => ({ text: ADVICE_CHIPS[a] }))],
  })),
});
writeFileSync(outHtml, html);

// One image of the whole page, for chats that show images but not HTML.
let png = null;
const pw = loadPlaywright([dirname(drafts[0])]);
if (pw) {
  try {
    const browser = await launchBrowser(pw, args.get("chrome"), args.has("allow-unsandboxed"));
    const page = await offline(await browser.newPage({ viewport: { width: 500 * Math.min(3, rows.length) + 60, height: 900 }, deviceScaleFactor: 1 }));
    await page.goto("file://" + outHtml);
    await page.waitForLoadState("load");
    await page.screenshot({ path: outPng, fullPage: true });
    await browser.close();
    png = outPng;
  } catch (e) { if (!e.launch) throw e; console.error(e.message); }
}

const distinctFail = args.has("require-distinct") && dupes.length > 0;
const hardFail = rows.some((r) => r.error || r.failed?.length);
const result = { index: outHtml, image: png, drafts: rows, sameLayout: dupes, distinct: dupes.length === 0 };
if (args.has("json")) console.log(JSON.stringify(result, null, 2));
else {
  for (const r of rows) console.log(`${r.letter}  ${basename(r.file)}  ${r.style || "?"} style, grid ${gridOf(r.skeleton) || "?"}  ${r.error ? `✗ ${r.error}` : r.failed.length ? `✗ ${r.failed.join("; ")}` : "✓ hard checks pass"}`);
  if (dupes.length) console.log(`${args.has("require-distinct") ? "✗" : "!"} same grid and panel order: ${dupes.map((d) => d.join("=")).join(", ")}`);
  console.log(`→ ${outHtml}${png ? `\n→ ${png}` : ""}`);
}
process.exit(distinctFail || hardFail ? 1 : 0);
