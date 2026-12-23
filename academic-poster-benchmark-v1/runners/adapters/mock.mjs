// Deterministic adapter for contract tests. No agent, no model, no network.
// options.mode: ok | no_output | timeout | tool_error | plugin_not_loaded
// options.fixture: path of the HTML poster to copy to out/poster.html (default tests/fixtures/mock-poster.html)
// options.board_mm: "WxH" page size of the canned PDF in millimetres (default 841x1189, A0 portrait)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const id = "mock";
export const MODES = ["ok", "no_output", "timeout", "tool_error", "plugin_not_loaded"];
const VERSION = "mock-1.0.0";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_FIXTURE = path.join(HERE, "..", "..", "tests", "fixtures", "mock-poster.html");

export async function probe() {
  return { available: true, client_version: VERSION, detail: "built-in mock adapter" };
}

/** A one-page PDF with the given page size and no content: enough for a page-size check. */
export function minimalPdf(widthMm, heightMm) {
  const pt = (mm) => ((mm * 72) / 25.4).toFixed(2);
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(widthMm)} ${pt(heightMm)}] /Resources << >> >>`,
  ];
  let body = "%PDF-1.4\n";
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(body.length); body += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = body.length;
  body += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) body += `${String(off).padStart(10, "0")} 00000 n \n`;
  body += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return body;
}

export async function run({ workspace, prompt, pluginDir, model, timeoutMs, logPath, options = {} }) {
  const mode = options.mode || "ok";
  if (!MODES.includes(mode)) throw new Error(`mock adapter: unknown mode "${mode}" (${MODES.join(", ")})`);
  const transcript = logPath || path.join(workspace, "logs", "transcript.jsonl");
  fs.mkdirSync(path.dirname(transcript), { recursive: true });
  const inputFiles = fs.readdirSync(path.join(workspace, "input"), { recursive: true })
    .map((f) => `input/${String(f).split(path.sep).join("/")}`)
    .filter((f) => fs.statSync(path.join(workspace, f)).isFile()).sort();
  const writes = mode === "ok" || mode === "tool_error" || mode === "plugin_not_loaded";
  if (writes) {
    const [w, h] = String(options.board_mm || "841x1189").split("x").map(Number);
    fs.copyFileSync(options.fixture ? path.resolve(options.fixture) : DEFAULT_FIXTURE, path.join(workspace, "out", "poster.html"));
    fs.writeFileSync(path.join(workspace, "out", "poster.pdf"), minimalPdf(w, h), "latin1");
  }
  const events = [
    { type: "init", mode, plugin_loaded: mode !== "plugin_not_loaded", prompt_chars: prompt.length },
    ...(mode === "no_output" ? [] : inputFiles.map((f) => ({ type: "read", path: f }))),
    ...(mode === "tool_error" ? [{ type: "tool_error", message: "canned tool error" }] : []),
    { type: "result", mode },
  ];
  fs.writeFileSync(transcript, events.map((e) => `${JSON.stringify(e)}\n`).join(""));
  const pluginLoaded = mode !== "plugin_not_loaded";
  return {
    exit: mode === "timeout" ? null : mode === "tool_error" ? 1 : 0,
    timed_out: mode === "timeout",
    refused: false,
    duration_ms: mode === "timeout" ? timeoutMs : 1,
    model: model || "mock-model",
    client_version: VERSION,
    token_usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, reasoning_tokens: 0, total_tokens: 0 },
    cost_usd: 0,
    human_interventions: 0,
    checks: {
      plugin_loaded: pluginLoaded,
      skill_invoked: pluginLoaded && mode !== "no_output" && mode !== "timeout",
      input_read: mode !== "no_output",
      tool_errors: mode === "tool_error",
      human_intervention: false,
    },
    evidence: { mock_mode: mode, plugin_dir_given: Boolean(pluginDir), input_files_read: mode === "no_output" ? [] : inputFiles },
    transcript_path: transcript,
    limitations: ["mock adapter: no agent ran; this line tests the harness, not a platform"],
  };
}
