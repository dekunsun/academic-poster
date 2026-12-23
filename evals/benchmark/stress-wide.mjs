#!/usr/bin/env node
// Stress experiment: one very wide figure. Synthetic posters whose results panel holds a figure of aspect
// 2:1, 3:1, 4:1, 6:1 or 8:1, in 2-, 3- and 4-column grids and with the plugin's own grid search
// (--preset best), on A0 portrait and A1 landscape. Records how large the figure is drawn and what the
// renderer says about it.
//   node evals/benchmark/stress-wide.mjs --out <dir> [--jobs N] [--keep <dir>] [--allow-unsandboxed]
import { stress, basePoster, statements, chartSvg } from "./lib.mjs";

const scenarios = [];
for (const board of ["A0-portrait", "A1-landscape"]) for (const aspect of [2, 3, 4, 6, 8]) {
  for (const cols of [2, 3, 4]) scenarios.push({ id: `${board}.a${aspect}.c${cols}`, board, aspect, layout: `grid-${cols}`, columns: cols });
  scenarios.push({ id: `${board}.a${aspect}.best`, board, aspect, layout: "preset-best", columns: 2, renderArgs: ["--preset", "best", "--keep-order"] });
}
const AREA = { "A0-portrait": 1.0, "A1-landscape": 0.5 };
stress({
  name: "stress-wide", argv: process.argv.slice(2), scenarios,
  note: "the figure is an SVG with 12 px lettering in a 1600-unit-wide drawing; lettering_pt_est is that lettering as printed",
  make: (sc) => {
    // About 450 words per square metre, spread over five text panels and the figure panel.
    const per = Math.round((450 * AREA[sc.board] - 40) / 6);
    const text = (id, heading, k) => ({ id, heading, kind: "text", statements: statements(id, per, k) });
    return {
      files: { "input/fig/wide.svg": chartSvg(1600, Math.round(1600 / sc.aspect)) },
      ref: basePoster({ title: `A synthetic poster with one figure of aspect ${sc.aspect} to one`, sections: [
        text("background", "Background", 1), text("method", "Method", 2),
        { id: "results", heading: "Results", kind: "figure", figure: { file: "input/fig/wide.svg", caption: { sid: "cap", text: "A synthetic trace drawn for this layout test.", facts: [] } }, statements: statements("results", Math.max(10, per - 10), 3) },
        text("analysis", "Analysis", 4), text("limits", "Limitations", 5), text("conclusions", "Conclusions", 6),
      ] }),
    };
  },
  row: (sc, m, probe, detail) => {
    const f = m.figures?.[0], fs = detail("figure-size");
    return {
      grid: m.grid, verdict: m.verdict, fig_width_pct_of_page: f?.width_pct ?? null, fig_height_pct_of_page: f?.height_pct ?? null, fig_area_pct_of_page: f?.area_pct ?? null,
      fig_width_pct_of_panel: f?.drawn_width_pct_of_panel ?? null, panel_width_pct_of_page: f?.panel_width_pct_of_page ?? null, box_fill_pct: f?.box_fill_pct ?? null,
      figure_size_state: fs?.state ?? null, figure_size_advice: fs?.state === "ADVICE" || fs?.state === "FAIL", lettering_pt_est: f?.lettering_pt_est ?? null,
      waste_pct: m.waste_pct, holes_pct: m.holes_pct, min_font_pt: m.min_font_pt, overflow: m.clipped_or_overflowing,
    };
  },
  columns: [{ key: "board" }, { key: "aspect" }, { key: "layout" }, { key: "grid" }, { key: "verdict" }, { key: "fig_width_pct_of_page", label: "fig w%" }, { key: "fig_height_pct_of_page", label: "fig h%" }, { key: "fig_area_pct_of_page", label: "fig area%" }, { key: "figure_size_state", label: "figure-size" }, { key: "lettering_pt_est", label: "lettering pt" }, { key: "waste_pct", label: "waste%" }, { key: "holes_pct", label: "holes%" }],
});
