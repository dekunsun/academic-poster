#!/usr/bin/env node
// Stress experiment: the header. Titles of 8, 16, 24, 32 and 48 words with 3, 6, 12 or 24 authors from 1, 2,
// 4 or 8 affiliations, in English and in Chinese, on A0 portrait and A1 landscape. Records the header's share
// of the page height and whether anything overflows.
//   node evals/benchmark/stress-title.mjs --out <dir> [--jobs N] [--keep <dir>] [--allow-unsandboxed]
import { stress, basePoster, statements, words } from "./lib.mjs";

const scenarios = [];
for (const board of ["A0-portrait", "A1-landscape"]) for (const lang of ["en", "zh"]) for (const tw of [8, 16, 24, 32, 48]) for (const [authors, affs] of [[3, 1], [6, 2], [12, 4], [24, 8]])
  scenarios.push({ id: `${board}.${lang}.t${tw}.a${authors}`, board, columns: board === "A0-portrait" ? 2 : 3, lang, title_words: tw, authors, affiliations: affs });
const FIRST = ["Ada", "Ben", "Cleo", "Dov", "Esme", "Finn", "Gwen", "Hugo"], LAST = ["Example", "Sample", "Placeholder", "Specimen", "Template", "Fixture"];
const ZH_NAME = "甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥天地";
const GREEK = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta"], ZH_UNIT = "甲乙丙丁戊己庚辛";
const AREA = { "A0-portrait": 1.0, "A1-landscape": 0.5 };
stress({
  name: "stress-title", argv: process.argv.slice(2), scenarios,
  note: "a Chinese title of n words is 2n characters, the way render.mjs counts words",
  make: (sc) => {
    const zh = sc.lang === "zh";
    const t = words(sc.title_words, 3, sc.lang);
    const authors = Array.from({ length: sc.authors }, (_, i) => ({ name: zh ? `作者${ZH_NAME[i]}` : `${FIRST[i % 8]} ${LAST[(i * 5 + Math.floor(i / 8)) % 6]}`, affiliations: [(i % sc.affiliations) + 1] }));
    const affiliations = Array.from({ length: sc.affiliations }, (_, i) => (zh ? `示例研究所${ZH_UNIT[i]}部，占位大学` : `Department of Placeholder Studies ${GREEK[i]}, Example Institute`));
    const per = Math.round((350 * AREA[sc.board]) / 6);
    const heads = zh ? ["背景", "方法", "结果", "分析", "局限", "结论"] : ["Background", "Method", "Results", "Analysis", "Limitations", "Conclusions"];
    return { ref: basePoster({ title: zh ? t : t.charAt(0).toUpperCase() + t.slice(1), lang: sc.lang, authors, affiliations, sections: heads.map((h, k) => ({ id: `s${k}`, heading: h, kind: "text", statements: statements(`s${k}`, per, k, 14, sc.lang) })) }) };
  },
  row: (sc, m, probe) => ({
    verdict: m.verdict, overflow_gate: m.hard_fail_ids?.includes("overflow") ?? null, header_height_pct: probe?.header?.height_pct ?? null, title_lines: probe?.header?.title_lines ?? null, title_pt: probe?.header?.title_pt ?? null,
    byline_lines: probe?.header?.byline_lines ?? null, header_overflows: probe?.header?.overflows ?? null, probe_clipped_text_rects: m.probe_clipped_text_rects, probe_text_outside_page: m.probe_text_outside_page,
    grid_overflow_px: m.grid_overflow_px, min_font_pt: m.min_font_pt, body_font_pt: m.body_font_pt, type_scale: m.type_scale, waste_pct: m.waste_pct, glyphs_missing: m.glyphs_missing,
  }),
  columns: [{ key: "board" }, { key: "lang" }, { key: "title_words", label: "title words" }, { key: "authors" }, { key: "affiliations", label: "affils" }, { key: "verdict" }, { key: "header_height_pct", label: "header h%" }, { key: "title_lines", label: "title lines" }, { key: "title_pt", label: "title pt" }, { key: "byline_lines", label: "byline lines" }, { key: "overflow_gate", label: "overflow gate" }, { key: "probe_clipped_text_rects", label: "clipped rects" }, { key: "body_font_pt", label: "body pt" }, { key: "type_scale", label: "scale" }],
});
