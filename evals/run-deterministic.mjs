// Deterministic Tier 1 evaluation suite for the academic-poster plugin.
// Runs in seconds with zero API/model calls, inside an isolated temporary workspace.
//
//   node evals/run-deterministic.mjs [--json] [--keep-temp]
import { spawn, spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const EVALS_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(EVALS_DIR, "..");
const PLUGIN_ROOT = join(REPO_ROOT, "plugins", "academic-poster");
const SKILL_DIR = join(PLUGIN_ROOT, "skills", "make-poster");
const RENDER_SCRIPT = join(SKILL_DIR, "scripts", "render.mjs");
const GALLERY_SCRIPT = join(SKILL_DIR, "scripts", "gallery.mjs");
const PREFS_SCRIPT = join(SKILL_DIR, "scripts", "prefs.mjs");
const MCP_SERVER = join(PLUGIN_ROOT, "scripts", "mcp-server.mjs");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const KEEP_TEMP = args.has("--keep-temp");

const results = [];
let playwrightMissing = false;

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

function walkFiles(dir, out = []) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(full, out);
    else if (ent.isFile()) out.push(full);
  }
  return out;
}

function parseJsonCommand(scriptPath, scriptArgs, cwd) {
  const run = spawnSync(process.execPath, [scriptPath, ...scriptArgs], {
    cwd,
    encoding: "utf8",
    timeout: 60000,
  });
  let parsed = null;
  try {
    parsed = JSON.parse((run.stdout || "").trim());
  } catch {
    parsed = null;
  }
  return { status: run.status ?? 2, stdout: run.stdout || "", stderr: run.stderr || "", parsed };
}

function luminance(hex) {
  const h = hex.replace("#", "");
  const rgb = [0, 2, 4].map((i) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function parsePdfMediaBoxMm(pdfPath) {
  const raw = readFileSync(pdfPath, "latin1");
  const m = raw.match(/\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/);
  assert(m, `Missing /MediaBox in generated PDF: ${pdfPath}`);
  const [x1, y1, x2, y2] = m.slice(1).map(Number);
  return {
    widthMm: ((x2 - x1) * 25.4) / 72,
    heightMm: ((y2 - y1) * 25.4) / 72,
  };
}

function parseFrontmatter(mdText) {
  const m = mdText.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n([\s\S]*))?$/);
  if (!m) return { fm: null, body: mdText };
  const fm = {};
  const lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const kv = line.match(/^([A-Za-z0-9_]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    const [, key, rawVal] = kv;
    let val = rawVal.trim();
    if (!val && i + 1 < lines.length && /^\s+/.test(lines[i + 1])) {
      // Nested object (e.g. target: { source: file, path: ... }) or multiline string.
      const nested = {};
      while (i + 1 < lines.length && /^\s+/.test(lines[i + 1])) {
        const sub = lines[++i].trim();
        const skv = sub.match(/^([A-Za-z0-9_]+)\s*:\s*(.*)$/);
        if (skv) nested[skv[1]] = skv[2].trim();
      }
      fm[key] = Object.keys(nested).length ? nested : "";
    } else {
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        const q = val[0];
        val = val.slice(1, -1);
        if (q === '"') val = val.replace(/\\\\/g, "\\").replace(/\\"/g, '"');
      }
      fm[key] = val;
    }
  }
  return { fm, body: m[2] ?? "" };
}

async function callMcpRoundtrip(clientCapabilities, requests) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [MCP_SERVER], {
      cwd: requests.cwd,
      stdio: ["pipe", "pipe", "pipe"],
    });
    const responses = new Map();
    let stdoutBuf = "";
    let stderrBuf = "";
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGKILL");
      reject(new Error(`MCP server timeout; stderr: ${stderrBuf}`));
    }, 10000);

    child.stderr.on("data", (d) => {
      stderrBuf += d.toString("utf8");
    });

    child.stdout.on("data", (chunk) => {
      stdoutBuf += chunk.toString("utf8");
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const msg = JSON.parse(line);
        if (msg.id !== undefined) responses.set(msg.id, msg);
      }
      if (responses.size >= requests.messages.length && !settled) {
        settled = true;
        clearTimeout(timer);
        child.stdin.end();
        child.kill("SIGTERM");
        resolvePromise({ responses, stderr: stderrBuf });
      }
    });

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    const initMsg = {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: clientCapabilities,
        clientInfo: { name: "deterministic-eval", version: "1.0.0" },
      },
    };
    child.stdin.write(`${JSON.stringify(initMsg)}\n`);
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
    for (const req of requests.messages.slice(1)) {
      child.stdin.write(`${JSON.stringify(req)}\n`);
    }
  });
}

async function runCase(id, title, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    results.push({ id, title, status: "PASS", ms: Date.now() - started, detail: detail || "" });
  } catch (err) {
    results.push({
      id,
      title,
      status: "FAIL",
      ms: Date.now() - started,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

const workRoot = mkdtempSync(join(tmpdir(), "academic-poster-evals-"));

try {
  // D1: Cross-platform manifests, budgets & scanner hygiene
  await runCase("D1", "Cross-platform manifests, sizes & scanner hygiene", async () => {
    const rootManifest = JSON.parse(readFileSync(join(PLUGIN_ROOT, "plugin.json"), "utf8"));
    const agyManifest = JSON.parse(readFileSync(join(PLUGIN_ROOT, ".antigravity-plugin", "plugin.json"), "utf8"));
    const claudeManifest = JSON.parse(readFileSync(join(PLUGIN_ROOT, ".claude-plugin", "plugin.json"), "utf8"));
    const mkt = JSON.parse(readFileSync(join(REPO_ROOT, ".claude-plugin", "marketplace.json"), "utf8"));

    assert(rootManifest.$schema === "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json", "Unexpected Agent Plugins schema");
    assert(rootManifest.name === "academic-poster", "root plugin.json name mismatch");
    assert(agyManifest.name === rootManifest.name && claudeManifest.name === rootManifest.name, "Plugin names diverge");
    assert(agyManifest.version === rootManifest.version && claudeManifest.version === rootManifest.version, "Manifest versions diverge across platforms");
    assert(mkt.plugins?.[0]?.source === "./plugins/academic-poster", "Marketplace source path mismatch");

    // Antigravity marketplace limits
    assert(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(agyManifest.name), "Antigravity name not kebab-case");
    assert(!/^(Antigravity|Gemini|Claude|Cursor)\b/i.test(agyManifest.displayName), "Antigravity displayName must not start with vendor prefix");
    assert(Array.isArray(agyManifest.suggestedPrompts) && agyManifest.suggestedPrompts.length <= 3, "Antigravity suggestedPrompts max 3");
    assert(existsSync(join(PLUGIN_ROOT, agyManifest.logo)), "Antigravity logo missing");

    // OpenAI submission directory limits
    const oa = rootManifest.extensions?.["com.openai"];
    assert(oa?.requires_local_executor === true, "OpenAI requires_local_executor must be true");
    assert(oa.interface?.displayName?.length <= 30, "OpenAI displayName > 30 chars");
    assert(oa.interface?.shortDescription?.length <= 30, "OpenAI shortDescription > 30 chars");
    assert(oa.interface?.longDescription?.length <= 4000, "OpenAI longDescription > 4000 chars");
    assert(Array.isArray(oa.interface?.defaultPrompt) && oa.interface.defaultPrompt.length <= 3, "OpenAI defaultPrompt > 3");
    assert(oa.interface.defaultPrompt.every((p) => p.length <= 128), "OpenAI defaultPrompt item > 128 chars");
    assert(contrastRatio(oa.interface.brandColor, "#ffffff") >= 2, "OpenAI brandColor contrast < 2:1 on white");
    assert(!existsSync(join(PLUGIN_ROOT, "hooks.json")) && !existsSync(join(PLUGIN_ROOT, "hooks")), "Hooks must stay absent for OpenAI directory eligibility");

    // SKILL.md byte limit (24 KB after frontmatter) + total non-image bundle limit (500 KiB for Claude Directory)
    const skillRaw = readFileSync(join(SKILL_DIR, "SKILL.md"), "utf8");
    const { fm, body } = parseFrontmatter(skillRaw);
    assert(fm?.name === "make-poster", "SKILL.md frontmatter name must match directory name");
    const bodyBytes = Buffer.byteLength(body, "utf8");
    assert(bodyBytes < 24000, `SKILL.md body (${bodyBytes} B) reaches 24,000 B Antigravity truncation limit`);

    const pluginFiles = walkFiles(PLUGIN_ROOT);
    const imgExts = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico"]);
    let nonImgBytes = 0;
    for (const f of pluginFiles) {
      const ext = extname(f).toLowerCase();
      const sz = statSync(f).size;
      if (!imgExts.has(ext)) nonImgBytes += sz;
      if ([".mjs", ".js", ".html"].includes(ext)) {
        const text = readFileSync(f, "utf8");
        assert(!/\bprocess\.env\b/.test(text), `Disallowed process.env read found in ${basename(f)}`);
      }
    }
    assert(nonImgBytes < 500 * 1024, `Non-image plugin payload ${nonImgBytes} B exceeds 500 KiB Claude cap`);

    for (const s of ["render.mjs", "gallery.mjs", "style-from.mjs"]) {
      const txt = readFileSync(join(SKILL_DIR, "scripts", s), "utf8");
      assert(!txt.startsWith("#!"), `${s} must not carry a shebang line`);
      assert(!/\b(homedir|tmpdir)\b/.test(txt), `${s} must not read homedir/tmpdir`);
    }

    return `version=${rootManifest.version}, skillBody=${bodyBytes}B, nonImageBundle=${(nonImgBytes / 1024).toFixed(1)}KiB`;
  });

  // Probe Playwright availability cleanly once on D2
  // D2: Template --init & exact PDF physical dimensions (A1-portrait & A0-landscape)
  await runCase("D2", "Template --init & PDF dimensions within 0.25 mm", async () => {
    const dir = join(workRoot, "d2-size");
    mkdirSync(dir, { recursive: true });
    const posterPath = join(dir, "poster.html");
    const initRun = spawnSync(process.execPath, [RENDER_SCRIPT, "--init", posterPath], { cwd: dir, encoding: "utf8" });
    assert(initRun.status === 0 && existsSync(posterPath), `--init failed: ${initRun.stderr}`);

    const a1 = parseJsonCommand(RENDER_SCRIPT, [posterPath, "--dry-run", "--keep-layout", "--no-png", "--json"], dir);
    if (a1.status === 2) {
      playwrightMissing = true;
      throw new Error(`Renderer unavailable (exit 2): ${a1.stderr.trim()}`);
    }
    assert(a1.status === 0 && a1.parsed?.report?.ok === true, `A1 render failed: ${a1.stdout} ${a1.stderr}`);
    assert(a1.parsed.engine === "playwright", `Expected Playwright measurement engine, got ${a1.parsed.engine}`);
    const boxA1 = parsePdfMediaBoxMm(join(dir, "poster.pdf"));
    const errA1 = Math.max(Math.abs(boxA1.widthMm - 594), Math.abs(boxA1.heightMm - 841));
    assert(errA1 <= 0.25, `A1 PDF size drift ${errA1.toFixed(2)} mm > 0.25 mm`);

    const outA0 = join(dir, "out-a0");
    const a0 = parseJsonCommand(
      RENDER_SCRIPT,
      [posterPath, "--size", "A0-landscape", "--out", outA0, "--dry-run", "--keep-layout", "--no-png", "--json"],
      dir
    );
    assert(a0.status === 0 && a0.parsed?.report?.ok === true, `A0 render failed: ${a0.stdout} ${a0.stderr}`);
    const boxA0 = parsePdfMediaBoxMm(join(outA0, "poster.pdf"));
    const errA0 = Math.max(Math.abs(boxA0.widthMm - 1189), Math.abs(boxA0.heightMm - 841));
    assert(errA0 <= 0.25, `A0 PDF size drift ${errA0.toFixed(2)} mm > 0.25 mm`);

    return `A1=${boxA1.widthMm.toFixed(2)}x${boxA1.heightMm.toFixed(2)}mm, A0=${boxA0.widthMm.toFixed(2)}x${boxA0.heightMm.toFixed(2)}mm`;
  });

  // D3: Adversarial layout failure detection (overflow + sub-note small type)
  await runCase("D3", "Adversarial overflow and small-text rejection", async () => {
    assert(!playwrightMissing, "Skipped: Playwright unavailable");
    const dir = join(workRoot, "d3-adv");
    mkdirSync(dir, { recursive: true });
    const posterPath = join(dir, "adv.html");
    spawnSync(process.execPath, [RENDER_SCRIPT, "--init", posterPath], { cwd: dir, encoding: "utf8" });

    let src = readFileSync(posterPath, "utf8");
    const filler = Array.from({ length: 45 }, (_, i) => `<p>Overflow sentence ${i + 1} testing box scroll height ceiling.</p>`).join("");
    src = src.replace("<p>Body text.</p>", `${filler}<p style="font-size:11px">Sub-threshold 11px text</p>`);
    writeFileSync(posterPath, src);

    const res = parseJsonCommand(RENDER_SCRIPT, [posterPath, "--keep-layout", "--dry-run", "--no-pdf", "--no-png", "--json"], dir);
    assert(res.status === 1, `Expected exit 1 on failing poster, got ${res.status}`);
    assert(res.parsed?.report?.ok === false, "Expected report.ok === false");
    assert(res.parsed.report.overflow.length > 0, "Expected overflow detection");
    assert(res.parsed.report.smallText.length > 0, "Expected smallText detection");
    return `overflowBoxes=${res.parsed.report.overflow.length}, smallTextHits=${res.parsed.report.smallText.length}`;
  });

  // D4: Evidence traceability checks (unsourcedNumbers + changedNumbers diffing)
  await runCase("D4", "Evidence traceability & hand-edited number detection", async () => {
    assert(!playwrightMissing, "Skipped: Playwright unavailable");
    const dir = join(workRoot, "d4-ev");
    mkdirSync(dir, { recursive: true });
    const posterPath = join(dir, "ev.html");
    spawnSync(process.execPath, [RENDER_SCRIPT, "--init", posterPath], { cwd: dir, encoding: "utf8" });

    let src = readFileSync(posterPath, "utf8");
    src = src.replace(
      '<div class="kpi"><span class="v" data-src="Table 2">0.60 → 0.95</span><span class="l">What the number measures</span></div>',
      '<div class="kpi"><span class="v" data-src="Table 1" data-nums="0.91">0.97</span><span class="l">Edited Value F1</span></div>' +
      '<div class="kpi"><span class="v">99.9%</span><span class="l">Unsourced KPI</span></div>'
    );
    writeFileSync(posterPath, src);

    const res = parseJsonCommand(RENDER_SCRIPT, [posterPath, "--keep-layout", "--dry-run", "--no-pdf", "--no-png", "--json"], dir);
    const r = res.parsed?.report;
    assert(r, "Missing JSON report");
    assert(r.unsourcedNumbers.includes("99.9%"), `Expected unsourcedNumbers to flag 99.9%, got ${JSON.stringify(r.unsourcedNumbers)}`);
    assert(
      r.changedNumbers.some((c) => c.was === "0.91" && c.now === "0.97" && c.src === "Table 1"),
      `Expected changedNumbers to flag 0.91 -> 0.97, got ${JSON.stringify(r.changedNumbers)}`
    );
    return `unsourced=${r.unsourcedNumbers.length}, changed=${r.changedNumbers.length}`;
  });

  // D5: Presets, palette derivation, prefs round-trip & side-by-side gallery
  await runCase("D5", "Presets, custom palette, prefs round-trip & gallery.mjs", async () => {
    assert(!playwrightMissing, "Skipped: Playwright unavailable");
    const dir = join(workRoot, "d5-gal");
    const draftsDir = join(dir, "drafts");
    mkdirSync(draftsDir, { recursive: true });
    const d1 = join(draftsDir, "a-story.html");
    const d2 = join(draftsDir, "b-results-first.html");
    spawnSync(process.execPath, [RENDER_SCRIPT, "--init", d1], { cwd: dir, encoding: "utf8" });
    copyFileSync(d1, d2);

    const presetRun = parseJsonCommand(
      RENDER_SCRIPT,
      [d2, "--preset", "results-first", "--palette", "#1a5c38", "--no-pdf", "--no-png", "--json"],
      dir
    );
    assert(presetRun.status === 0 && presetRun.parsed?.report?.ok === true, `Preset/palette failed: ${presetRun.stderr}`);
    assert(readFileSync(d2, "utf8").includes("#1a5c38"), "Palette #1a5c38 was not written into HTML");

    const galOut = join(draftsDir, "gallery.html");
    const galRun = spawnSync(process.execPath, [GALLERY_SCRIPT, d1, d2, "--out", galOut], { cwd: dir, encoding: "utf8" });
    assert(galRun.status === 0, `gallery.mjs failed: ${galRun.stderr}\n${galRun.stdout}`);
    assert(existsSync(galOut), "gallery.html not created");
    assert(existsSync(join(draftsDir, "gallery.png")) && statSync(join(draftsDir, "gallery.png")).size > 10000, "gallery.png missing or empty");

    // Verify prefs.mjs isolated save/show/forget without touching user home
    const prefFile = join(dir, "style.json");
    const psSave = spawnSync(process.execPath, [PREFS_SCRIPT, "save", "--file", prefFile, "--colour", "#1a5c38", "--size", "A0-portrait"], { cwd: dir, encoding: "utf8" });
    assert(psSave.status === 0, `prefs save failed: ${psSave.stderr}`);
    const psShow = spawnSync(process.execPath, [PREFS_SCRIPT, "show", "--file", prefFile], { cwd: dir, encoding: "utf8" });
    assert(psShow.status === 0 && JSON.parse(psShow.stdout).colour === "#1a5c38", "prefs show mismatch");

    return "preset+palette+gallery+prefs passed";
  });

  // D6: MCP App stdio server UI vs CLI negotiation & workspace path sandbox
  await runCase("D6", "MCP App stdio protocol, UI/CLI gating & path sandbox", async () => {
    const dir = join(workRoot, "d6-mcp");
    mkdirSync(dir, { recursive: true });
    spawnSync(process.execPath, [RENDER_SCRIPT, "--init", join(dir, "poster.html")], { cwd: dir, encoding: "utf8" });

    const uiRun = await callMcpRoundtrip(
      { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } } },
      {
        cwd: dir,
        messages: [
          { jsonrpc: "2.0", id: 1 },
          { jsonrpc: "2.0", id: 2, method: "resources/list", params: {} },
          { jsonrpc: "2.0", id: 3, method: "tools/list", params: {} },
          { jsonrpc: "2.0", id: 4, method: "resources/read", params: { uri: "ui://academic-poster/studio.html" } },
          { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "studio_load", arguments: { path: "../../etc/passwd" } } },
        ],
      }
    );

    const uiInit = uiRun.responses.get(1)?.result;
    assert(uiInit?.serverInfo?.name === "academic-poster-studio", "Unexpected MCP server name");
    const resources = uiRun.responses.get(2)?.result?.resources || [];
    assert(resources.some((r) => r.uri === "ui://academic-poster/drafts.html"), "Missing drafts UI resource");
    assert(resources.some((r) => r.uri === "ui://academic-poster/studio.html"), "Missing studio UI resource");
    const uiTools = uiRun.responses.get(3)?.result?.tools || [];
    assert(uiTools.length === 8, `Expected 8 UI tools for MCP Apps client, got ${uiTools.length}`);
    const studioRes = uiRun.responses.get(4)?.result?.contents?.[0];
    assert(studioRes?.mimeType === "text/html;profile=mcp-app" && studioRes.text.includes("poster"), "Studio UI HTML missing");
    const traversal = uiRun.responses.get(5)?.result;
    assert(traversal?.isError === true, "Path traversal outside workspace was not rejected");

    const cliRun = await callMcpRoundtrip(
      {},
      {
        cwd: dir,
        messages: [
          { jsonrpc: "2.0", id: 1 },
          { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
          { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "open_poster_studio", arguments: { path: "poster.html" } } },
        ],
      }
    );
    const cliTools = cliRun.responses.get(2)?.result?.tools || [];
    assert(cliTools.length === 2, `CLI-only client should expose 2 public tools, got ${cliTools.length}`);
    assert(!cliTools[0]._meta, "CLI-only client tools should omit _meta UI bindings");
    const fallbackOut = cliRun.responses.get(3)?.result;
    assert(!fallbackOut?.isError && fallbackOut?.content?.[0]?.text?.includes("poster.html"), "CLI fallback output missing path");

    return `uiTools=${uiTools.length}, cliTools=${cliTools.length}, sandboxBlocked=true`;
  });

  // D7: Golden BioEvidenceBench example & behavioral eval case schema validation
  await runCase("D7", "Golden example & eval cases schema/regex verification", async () => {
    assert(!playwrightMissing, "Skipped: Playwright unavailable");
    const exPoster = join(REPO_ROOT, "examples", "bioevidencebench", "poster.html");
    const exRes = parseJsonCommand(RENDER_SCRIPT, [exPoster, "--dry-run", "--keep-layout", "--no-pdf", "--no-png", "--json"], dirname(exPoster));
    assert(exRes.status === 0 && exRes.parsed?.report?.ok === true, `Golden BioEvidenceBench failed: ${exRes.stdout}`);
    assert(exRes.parsed.report.unsourcedNumbers.length === 0, "Golden poster should have 0 unsourced numbers");

    const casesCatalog = JSON.parse(readFileSync(join(EVALS_DIR, "cases.json"), "utf8"));
    const rubricSchema = JSON.parse(readFileSync(join(EVALS_DIR, "rubric.schema.json"), "utf8"));
    assert(rubricSchema.required?.includes("overall_pass"), "Invalid rubric.schema.json");
    assert(Array.isArray(casesCatalog.cases) && casesCatalog.cases.length === 8, "Expected 8 cases in evals/cases.json");
    const pos = casesCatalog.cases.filter((c) => c.polarity === "positive");
    const neg = casesCatalog.cases.filter((c) => c.polarity === "negative");
    assert(pos.length === 5 && neg.length === 3, `Expected 5 positive + 3 negative cases, got ${pos.length} + ${neg.length}`);

    const ALLOWED_PROMPT_KEYS = new Set([
      "schema_version", "name", "description", "tags", "plugins", "runs",
      "expected_outcome", "model", "max_turns", "timeout_seconds",
      "allowed_tools", "disallowed_tools", "append_system_prompt", "env",
    ]);
    const ALLOWED_GRADER_TYPES = new Set(["regex", "tool_used", "tool_order", "file_exists", "llm", "baseline"]);

    for (const c of casesCatalog.cases) {
      const caseDir = join(EVALS_DIR, "cases", c.id);
      assert(existsSync(caseDir), `Missing case directory ${c.id}`);
      const promptPath = join(caseDir, "prompt.md");
      assert(existsSync(promptPath), `Missing prompt.md in ${c.id}`);
      const { fm, body } = parseFrontmatter(readFileSync(promptPath, "utf8"));
      assert(fm && body.trim().length > 10, `Invalid prompt.md in ${c.id}`);
      for (const k of Object.keys(fm)) assert(ALLOWED_PROMPT_KEYS.has(k), `Unknown frontmatter key "${k}" in ${c.id}/prompt.md`);

      const gradersDir = join(caseDir, "graders");
      assert(existsSync(gradersDir), `Missing graders/ in ${c.id}`);
      const graders = readdirSync(gradersDir).filter((f) => f.endsWith(".md"));
      assert(graders.length >= 2, `Case ${c.id} needs >= 2 graders`);
      for (const g of graders) {
        const parsed = parseFrontmatter(readFileSync(join(gradersDir, g), "utf8"));
        assert(parsed.fm && ALLOWED_GRADER_TYPES.has(parsed.fm.type), `Invalid grader type in ${c.id}/graders/${g}`);
        if (parsed.fm.type === "regex" || parsed.fm.type === "tool_used") {
          const pat = parsed.fm.pattern ?? parsed.fm.input_match;
          assert(pat && !/\(\?[imsx]+\)/.test(pat), `Inline regex flag unsupported in ${c.id}/graders/${g}: ${pat}`);
          new RegExp(pat, parsed.fm.flags || "");
        }
      }
    }

    return `goldenOk=true, cases=${pos.length}pos+${neg.length}neg`;
  });
} finally {
  if (!KEEP_TEMP) {
    rmSync(workRoot, { recursive: true, force: true });
  }
}

const passed = results.filter((r) => r.status === "PASS").length;
const failed = results.filter((r) => r.status === "FAIL").length;
const summary = { passed, failed, total: results.length, results };

if (JSON_OUT) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  for (const r of results) {
    const icon = r.status === "PASS" ? "✓" : "✗";
    const info = r.status === "PASS" ? r.detail : r.error;
    console.log(`${icon} ${r.id} (${r.ms}ms) ${r.title} — ${info}`);
  }
  console.log(`\nDeterministic eval summary: ${passed}/${results.length} passed.`);
}

process.exit(failed > 0 ? 1 : 0);
