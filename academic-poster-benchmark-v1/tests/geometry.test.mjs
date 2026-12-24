import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { measureGeometry } from "../graders/geometry.mjs";
const dir = mkdtempSync(join(tmpdir(), "geometry-"));
test.after(() => rmSync(dir, { recursive: true, force: true }));
let n = 0;
async function run(body) { const poster = join(dir, `${n++}.html`); writeFileSync(poster, `<!doctype html><meta charset=utf-8><style>*{margin:0;box-sizing:border-box}body{font:20px/1.3 sans-serif}div{position:absolute}</style>${body}`); return measureGeometry({ poster, widthMm: 264.6, heightMm: 264.6 }); }
const cases = [
  ["a sound page has no finding", `<div style="left:10px;top:10px;width:300px;background:#eee">Plain text that wraps inside its own box without trouble</div>`, null],
  ["text past the page edge", `<div style="left:900px;top:10px;width:300px;white-space:nowrap">This line runs past the right edge</div>`, "off_page"],
  ["text cut off by its box", `<div style="left:10px;top:10px;width:200px;height:30px;overflow:hidden">Several lines of text that cannot all be seen here because the box is short</div>`, "clipped"],
  ["text running out of a filled box", `<div style="left:10px;top:10px;width:200px;height:30px;background:#eee">Several lines of text that run out below the grey box they belong to</div>`, "escaped"],
  ["two texts printed over each other", `<div style="left:10px;top:10px">First sentence here</div><div style="left:14px;top:14px">Second sentence here</div>`, "overlaps"],
  ["a label for screen readers only", `<div style="left:10px;top:10px"><span style="position:absolute;width:1px;height:1px;overflow:hidden;white-space:nowrap">Subtitle: </span>Visible words</div>`, null],
  ["中文 text cut off", `<div style="left:10px;top:10px;width:200px;height:30px;overflow:hidden">这一段中文文字很长，盒子太矮，所以后面的几行看不到，应当被检查出来</div>`, "clipped"],
];
for (const [name, body, kind] of cases) test(name, async (t) => {
  const m = await run(body);
  if (!m) return t.skip("no browser here");
  assert.equal(m.overflow, kind !== null, JSON.stringify(m));
  if (kind) assert.ok(m[kind].length > 0, JSON.stringify(m));
});
