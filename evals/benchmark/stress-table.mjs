#!/usr/bin/env node
// Stress experiment: tables. A five-row table with 3 to 8 columns and cells of 1, 2, 4, 8 or 12 words, in a
// two-column grid on A0 portrait and a three-column grid on A1 landscape. Records wrapped cells, whether the
// table leaves its panel, and the type size.
//   node evals/benchmark/stress-table.mjs --out <dir> [--jobs N] [--keep <dir>] [--allow-unsandboxed]
import { stress, basePoster, statements, words } from "./lib.mjs";

const scenarios = [];
for (const [board, columns] of [["A0-portrait", 2], ["A1-landscape", 3]]) for (const tcols of [3, 4, 5, 6, 7, 8]) for (const cell of [1, 2, 4, 8, 12])
  scenarios.push({ id: `${board}.t${tcols}.w${cell}`, board, columns, table_columns: tcols, cell_words: cell });
const AREA = { "A0-portrait": 1.0, "A1-landscape": 0.5 };
stress({
  name: "stress-table", argv: process.argv.slice(2), scenarios,
  make: (sc) => {
    const per = Math.round((300 * AREA[sc.board]) / 4);
    const text = (id, heading, k) => ({ id, heading, kind: "text", statements: statements(id, per, k) });
    const head = Array.from({ length: sc.table_columns }, (_, i) => (i === 0 ? "Condition" : `Measure ${"ABCDEFGH"[i]}`));
    const rows = Array.from({ length: 5 }, (_, r) => Array.from({ length: sc.table_columns }, (_, c) => (c === 0 ? `Setting ${"PQRST"[r]}` : words(sc.cell_words, r * 8 + c))));
    return { ref: basePoster({ title: `A synthetic poster with a table of ${sc.table_columns === 8 ? "eight" : sc.table_columns} columns`, sections: [
      text("background", "Background", 1),
      { id: "table", heading: "Results table", kind: "table", table: { columns: head, rows, caption: { sid: "cap", text: "A synthetic table of filler words for this layout test.", facts: [] } }, statements: [] },
      text("method", "Method", 2), text("limits", "Limitations", 3),
    ] }) };
  },
  row: (sc, m, probe) => {
    const t = probe?.tables?.[0];
    return {
      grid: m.grid, verdict: m.verdict, overflow_gate: m.hard_fail_ids?.includes("overflow") ?? null, overflow_panels: m.overflow_panels,
      cells: t?.cells ?? null, wrapped_cells: t?.wrapped_cells ?? null, max_lines_in_cell: t?.max_lines_in_cell ?? null, cells_text_overflow: t?.cells_text_overflow ?? null,
      table_leaves_panel: t ? t.overflows_width || t.overflows_height : null, table_into_padding_px: t?.into_padding_px ?? null, table_width_pct_of_panel: t?.width_pct_of_panel ?? null, table_height_pct_of_page: t?.height_pct_of_page ?? null,
      table_font_pt: t?.font_pt ?? null, min_font_pt: m.min_font_pt, body_font_pt: m.body_font_pt, type_scale: m.type_scale, probe_clipped_text_rects: m.probe_clipped_text_rects, waste_pct: m.waste_pct,
    };
  },
  columns: [{ key: "board" }, { key: "table_columns", label: "cols" }, { key: "cell_words", label: "words/cell" }, { key: "verdict" }, { key: "overflow_gate", label: "overflow gate" }, { key: "wrapped_cells", label: "wrapped" }, { key: "max_lines_in_cell", label: "max lines" }, { key: "table_leaves_panel", label: "leaves panel" }, { key: "table_into_padding_px", label: "into padding px" }, { key: "table_font_pt", label: "table pt" }, { key: "type_scale", label: "scale" }, { key: "table_height_pct_of_page", label: "table h%" }, { key: "probe_clipped_text_rects", label: "clipped rects" }],
});
