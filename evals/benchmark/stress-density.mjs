#!/usr/bin/env node
// Stress experiment: word density. The same six-panel poster (two of the panels hold a figure) with its body
// text scaled to about 200, 400, 600, 800, 1000 and 1300 words per square metre, on A0 and A1 portrait, in the
// two-column grid it is written in and with the plugin's own grid search. Records what the renderer measured;
// it does not judge the 400-600 words per square metre advice.
//   node evals/benchmark/stress-density.mjs --out <dir> [--jobs N] [--keep <dir>] [--allow-unsandboxed]
import { stress, basePoster, statements, chartSvg } from "./lib.mjs";

const scenarios = [];
for (const board of ["A0-portrait", "A1-portrait"]) for (const target of [200, 400, 600, 800, 1000, 1300]) {
  scenarios.push({ id: `${board}.d${target}.grid`, board, columns: 2, target_words_per_m2: target, layout: "grid-2" });
  scenarios.push({ id: `${board}.d${target}.best`, board, columns: 2, target_words_per_m2: target, layout: "preset-best", renderArgs: ["--preset", "best", "--keep-order"] });
}
const AREA = { "A0-portrait": 1.0, "A1-portrait": 0.5 };
stress({
  name: "stress-density", argv: process.argv.slice(2), scenarios,
  note: "words are counted by render.mjs (words_per_m2); the target is what the generator aimed for",
  make: (sc) => {
    // The title, main finding, headings and two captions take about 60 words; the rest is body text.
    const body = Math.max(30, Math.round(sc.target_words_per_m2 * AREA[sc.board]) - 60);
    const share = [0.2, 0.2, 0.12, 0.12, 0.18, 0.18];
    const st = (k) => statements(`s${k}`, Math.max(4, Math.round(body * share[k])), k, 16);
    const fig = (k, heading, file) => ({ id: `s${k}`, heading, kind: "figure", figure: { file, caption: { sid: `cap${k}`, text: "A synthetic trace drawn for this layout test.", facts: [] } }, statements: st(k) });
    return {
      files: { "input/fig/a.svg": chartSvg(960, 600, "Trace A"), "input/fig/b.svg": chartSvg(960, 600, "Trace B") },
      ref: basePoster({ title: "A synthetic poster for a word density test", sections: [
        { id: "s0", heading: "Background", kind: "text", statements: st(0) }, { id: "s1", heading: "Method", kind: "text", statements: st(1) },
        fig(2, "Results", "input/fig/a.svg"), fig(3, "Second result", "input/fig/b.svg"),
        { id: "s4", heading: "Limitations", kind: "text", statements: st(4) }, { id: "s5", heading: "Conclusions", kind: "text", statements: st(5) },
      ] }),
    };
  },
  row: (sc, m, probe, detail) => ({
    grid: m.grid, verdict: m.verdict, words: m.words, words_per_m2: m.words_per_m2, overflow_gate: m.hard_fail_ids?.includes("overflow") ?? null, overflow_count: m.overflow_count, overflow_px_max: m.overflow_px_max,
    figure_size_state: detail("figure-size")?.state ?? null, density_state: detail("density")?.state ?? null, type_state: detail("type")?.state ?? null, whitespace_state: detail("whitespace")?.state ?? null,
    min_font_pt: m.min_font_pt, body_font_pt: m.body_font_pt, type_scale: m.type_scale, waste_pct: m.waste_pct, holes_pct: m.holes_pct,
    min_figure_height_pct: m.min_figure_height_pct, min_figure_area_pct: m.min_figure_area_pct, min_lettering_pt_est: m.min_lettering_pt_est, probe_clipped_text_rects: m.probe_clipped_text_rects,
  }),
  columns: [{ key: "board" }, { key: "target_words_per_m2", label: "target w/m2" }, { key: "layout" }, { key: "words_per_m2", label: "measured w/m2" }, { key: "grid" }, { key: "verdict" }, { key: "overflow_gate", label: "overflow gate" }, { key: "figure_size_state", label: "figure-size" }, { key: "type_state", label: "type" }, { key: "body_font_pt", label: "body pt" }, { key: "min_font_pt", label: "min pt" }, { key: "type_scale", label: "scale" }, { key: "waste_pct", label: "waste%" }, { key: "holes_pct", label: "holes%" }, { key: "min_figure_height_pct", label: "min fig h%" }, { key: "probe_clipped_text_rects", label: "clipped rects" }],
});
