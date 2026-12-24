// Child-process helpers shared by the adapters.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";

/** Runs `bin args` briefly and returns trimmed stdout, or null when the binary is missing or fails. */
export function tryVersion(bin, args = ["--version"]) {
  const r = spawnSync(bin, args, { encoding: "utf8", timeout: 20000 });
  if (r.error || r.status !== 0) return null;
  return (r.stdout || "").trim().split("\n")[0] || null;
}

/**
 * Runs a client to completion with stdout written to stdoutPath and stderr to stderrPath.
 * The child gets no stdin. On timeout the whole process group is killed (SIGTERM, then SIGKILL after 5 s).
 * Resolves { exit, signal, timed_out, duration_ms, spawn_error }.
 */
export function runToFile({ bin, args, cwd, stdoutPath, stderrPath, timeoutMs }) {
  return new Promise((resolve) => {
    const started = Date.now();
    const out = fs.openSync(stdoutPath, "w");
    const err = fs.openSync(stderrPath, "w");
    let child;
    const done = (r) => {
      fs.closeSync(out);
      fs.closeSync(err);
      resolve({ duration_ms: Date.now() - started, ...r });
    };
    try {
      child = spawn(bin, args, { cwd, stdio: ["ignore", out, err], detached: true });
    } catch (e) {
      done({ exit: null, signal: null, timed_out: false, spawn_error: String(e.message || e) });
      return;
    }
    let timedOut = false;
    let finished = false;
    const kill = (sig) => {
      try { process.kill(-child.pid, sig); } catch { try { child.kill(sig); } catch { /* already gone */ } }
    };
    const timer = timeoutMs > 0 ? setTimeout(() => {
      timedOut = true;
      kill("SIGTERM");
      setTimeout(() => { if (!finished) kill("SIGKILL"); }, 5000).unref();
    }, timeoutMs) : null;
    child.on("error", (e) => {
      if (finished) return;
      finished = true;
      if (timer) clearTimeout(timer);
      done({ exit: null, signal: null, timed_out: false, spawn_error: String(e.message || e) });
    });
    child.on("close", (code, signal) => {
      if (finished) return;
      finished = true;
      if (timer) clearTimeout(timer);
      done({ exit: code, signal, timed_out: timedOut, spawn_error: null });
    });
  });
}

/** Parses a JSON Lines file; lines that are not JSON are counted, not thrown. */
export function readJsonl(file) {
  const events = [];
  let bad = 0;
  if (!fs.existsSync(file)) return { events, bad };
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try { events.push(JSON.parse(line)); } catch { bad += 1; }
  }
  return { events, bad };
}

/** Skill names (folder names holding a SKILL.md) and manifest of a plugin folder. */
export function describePlugin(pluginDir) {
  const out = { name: null, version: null, skills: [] };
  if (!pluginDir) return out;
  for (const rel of ["plugin.json", ".claude-plugin/plugin.json", ".codex-plugin/plugin.json", ".antigravity-plugin/plugin.json"]) {
    const f = `${pluginDir}/${rel}`;
    if (fs.existsSync(f)) {
      try {
        const m = JSON.parse(fs.readFileSync(f, "utf8"));
        out.name = out.name || m.name || null;
        out.version = out.version || m.version || null;
      } catch { /* unreadable manifest: leave null */ }
    }
  }
  const skillsDir = `${pluginDir}/skills`;
  if (fs.existsSync(skillsDir)) {
    out.skills = fs.readdirSync(skillsDir).filter((n) => fs.existsSync(`${skillsDir}/${n}/SKILL.md`)).sort();
  }
  return out;
}
