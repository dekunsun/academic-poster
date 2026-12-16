// Local MCP stdio server for the Academic Poster plugin.
// Serves MCP Apps (io.modelcontextprotocol/ui, 2026-01-26) for Antigravity and compatible hosts,
// with plain-text tool fallbacks when the host does not advertise UI support.
// Zero external dependencies and zero environment variable reads.

import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SERVER_NAME = "academic-poster-studio";
const SERVER_VERSION = "1.1.1";
const RESOURCE_MIME_TYPE = "text/html;profile=mcp-app";
const MAX_READ_BYTES = 8 * 1024 * 1024;
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = resolve(SCRIPT_DIR, "..");
const UI_DIR = join(PLUGIN_ROOT, "ui");
const RENDER_SCRIPT = join(PLUGIN_ROOT, "skills", "make-poster", "scripts", "render.mjs");
const TEMPLATE_HTML = join(PLUGIN_ROOT, "skills", "make-poster", "assets", "template.html");

let activeRootDir = resolve(process.cwd());
let clientSupportsUi = false;
const allowedPreviewDirs = new Set([activeRootDir]);

const DRAFTS_URI = "ui://academic-poster/drafts.html";
const STUDIO_URI = "ui://academic-poster/studio.html";

const SENSITIVE_PATH_PARTS = new Set([".ssh", ".gnupg", ".aws", ".git", ".kube"]);

const MIME_BY_EXT = new Map([
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".gif", "image/gif"],
  [".svg", "image/svg+xml"],
]);

function inferHomePrefix() {
  for (const candidate of [PLUGIN_ROOT, activeRootDir]) {
    const m = /^(\/Users\/[^/]+|\/home\/[^/]+|[A-Za-z]:\\Users\\[^\\]+)/.exec(candidate);
    if (m) return m[1];
  }
  return null;
}

function expandHomeShortcut(rawPath) {
  const s = String(rawPath ?? "").trim();
  if (s === "~" || s.startsWith("~/") || s.startsWith("~\\")) {
    const home = inferHomePrefix();
    if (home) {
      return s.length <= 2 ? home : join(home, s.slice(2));
    }
  }
  return s;
}

function hasSensitivePart(targetPath) {
  const parts = String(targetPath ?? "").split(/[\\/]+/);
  return parts.some((p) => SENSITIVE_PATH_PARTS.has(p));
}

function isInside(parentDir, targetPath) {
  const rel = relative(parentDir, targetPath);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

function resolveWorkspacePath(rawPath) {
  if (typeof rawPath !== "string" || !rawPath.trim() || rawPath.includes("\0")) {
    throw new Error("A file path is required.");
  }
  const expanded = expandHomeShortcut(rawPath);
  const resolved = resolve(activeRootDir, expanded);
  if (hasSensitivePart(resolved) || !isInside(activeRootDir, resolved)) {
    throw new Error(`Path must stay inside the workspace (${activeRootDir}): ${rawPath}`);
  }
  return resolved;
}

function resolvePosterOrDirPath(rawPath) {
  if (typeof rawPath !== "string" || !rawPath.trim() || rawPath.includes("\0")) {
    throw new Error("A file or folder path is required.");
  }
  const expanded = expandHomeShortcut(rawPath);
  const resolved = resolve(activeRootDir, expanded);
  if (hasSensitivePart(resolved)) {
    throw new Error(`Refusing protected directory in path: ${rawPath}`);
  }
  if (!existsSync(resolved)) {
    throw new Error(`Path not found: ${rawPath}`);
  }
  const st = statSync(resolved);
  if (st.isDirectory()) {
    return { abs: resolved, isDir: true };
  }
  if (st.isFile() && (/\.html?$/i.test(resolved) || isInside(activeRootDir, resolved))) {
    return { abs: resolved, isDir: false };
  }
  throw new Error(`Path must be an existing folder or poster .html file: ${rawPath}`);
}

function resolvePreviewImagePath(rawPath) {
  if (typeof rawPath !== "string" || !rawPath.trim() || rawPath.includes("\0")) {
    throw new Error("An image path is required.");
  }
  const resolved = resolve(activeRootDir, rawPath.trim());
  for (const allowed of allowedPreviewDirs) {
    if (!hasSensitivePart(resolved) && isInside(allowed, resolved)) return resolved;
  }
  throw new Error(`Preview image path is outside allowed workspace directories: ${rawPath}`);
}

function toRelPath(absPath) {
  const rel = relative(activeRootDir, absPath).split("\\").join("/");
  return rel || basename(absPath);
}

function blankComments(src) {
  return src.replace(/<!--[\s\S]*?-->/g, (c) => " ".repeat(c.length));
}

function decodeHtmlEntities(s) {
  return String(s ?? "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function stripTags(s) {
  return decodeHtmlEntities(String(s ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim());
}

// Find a balanced element span starting at a regex match of its opening tag, ignoring HTML comments.
function findBalancedElement(src, openTagRegex) {
  const blank = blankComments(src);
  const open = openTagRegex.exec(blank);
  if (!open) return null;
  const tagNameMatch = /^<([a-z0-9]+)/i.exec(open[0]);
  if (!tagNameMatch) return null;
  const tagName = tagNameMatch[1].toLowerCase();
  const tokenRe = new RegExp(`<!--[\\s\\S]*?-->|<(?:/)?${tagName}\\b[^>]*>`, "gi");
  tokenRe.lastIndex = open.index + open[0].length;
  let depth = 1;
  let match;
  while ((match = tokenRe.exec(blank)) !== null) {
    const tok = match[0];
    if (tok.startsWith("<!--")) continue;
    if (tok.startsWith("</")) {
      depth -= 1;
      if (depth === 0) {
        return {
          start: open.index,
          openEnd: open.index + open[0].length,
          closeStart: match.index,
          end: match.index + tok.length,
          html: src.slice(open.index, match.index + tok.length),
        };
      }
    } else if (!tok.endsWith("/>")) {
      depth += 1;
    }
  }
  return null;
}

function getBodyInfo(src) {
  const blank = blankComments(src);
  const m = /<body\b([^>]*)>/i.exec(blank);
  if (!m) return { size: "A1-portrait", bodyStyle: "" };
  const attrs = src.slice(m.index + 5, m.index + m[0].length - 1);
  const sizeMatch = /\bdata-size="([^"]+)"/i.exec(attrs);
  const styleMatch = /\bstyle="([^"]*)"/i.exec(attrs);
  return {
    size: sizeMatch?.[1] || "A1-portrait",
    bodyStyle: styleMatch ? decodeHtmlEntities(styleMatch[1]) : "",
  };
}

function setAttrInOpenTag(tag, attrName, attrValue) {
  const blankTag = tag;
  const re = new RegExp(`\\b${attrName}="([^"]*)"`, "i");
  const safeVal = String(attrValue ?? "").replace(/"/g, "&quot;");
  if (re.test(blankTag)) {
    return tag.replace(re, `${attrName}="${safeVal}"`);
  }
  return tag.replace(/>$/, ` ${attrName}="${safeVal}">`);
}

function extractStyles(src) {
  const blank = blankComments(src);
  const styles = [];
  const re = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let m;
  while ((m = re.exec(blank)) !== null) {
    styles.push(src.slice(m.index + m[0].indexOf(">") + 1, m.index + m[0].length - "</style>".length));
  }
  return styles.join("\n");
}

function extractMeta(src, name) {
  const blank = blankComments(src);
  const re = new RegExp(`<meta\\b[^>]*\\bname="${name}"[^>]*\\bcontent="([^"]*)"[^>]*>`, "i");
  const m = re.exec(blank);
  if (m) return decodeHtmlEntities(m[1]);
  const reRev = new RegExp(`<meta\\b[^>]*\\bcontent="([^"]*)"[^>]*\\bname="${name}"[^>]*>`, "i");
  const m2 = reRev.exec(blank);
  return m2 ? decodeHtmlEntities(m2[1]) : "";
}

function extractTitleTag(src) {
  const blank = blankComments(src);
  const m = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(blank);
  return m ? decodeHtmlEntities(m[1].trim()) : "";
}

function summarizePosterFile(absPath) {
  const st = statSync(absPath);
  if (st.size > MAX_READ_BYTES) {
    throw new Error(`Poster file exceeds 8 MiB limit: ${absPath}`);
  }
  const src = readFileSync(absPath, "utf8");
  const { size, bodyStyle } = getBodyInfo(src);
  const h1Match = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(blankComments(src));
  const headline = h1Match ? stripTags(h1Match[1]) : extractTitleTag(src);
  const variant = extractMeta(src, "poster-variant");
  const pitch = extractMeta(src, "poster-pitch");

  const boxTitles = [];
  for (const bm of blankComments(src).matchAll(/<section\b[^>]*\bclass="[^"]*\bbox\b[^"]*"[^>]*>[\s\S]*?<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)) {
    boxTitles.push(stripTags(bm[1]));
  }
  const kpiMatches = [...blankComments(src).matchAll(/<span\b[^>]*\bclass="[^"]*\bv\b[^"]*"[^>]*>/gi)];
  const unsourcedKpiCount = kpiMatches.filter((m) => !/\bdata-src="/i.test(m[0])).length;

  const base = basename(absPath).replace(/\.html?$/i, "");
  const previewPath = join(dirname(absPath), `${base}-preview.png`);
  const hasPreview = existsSync(previewPath);

  return {
    path: toRelPath(absPath),
    absPath,
    name: basename(absPath),
    size,
    bodyStyle,
    headline,
    variant: variant || base,
    pitch,
    boxCount: boxTitles.length,
    boxTitles,
    kpiCount: kpiMatches.length,
    unsourcedKpiCount,
    hasPreview,
    previewPath: hasPreview ? toRelPath(previewPath) : null,
  };
}

function isPosterHtml(absPath) {
  try {
    const st = statSync(absPath);
    if (!st.isFile() || st.size > MAX_READ_BYTES) return false;
    const head = readFileSync(absPath, "utf8").slice(0, 12000);
    return /class="[^"]*\bposter\b/i.test(head) && /data-size="A[01]-(?:portrait|landscape)"/i.test(head);
  } catch {
    return false;
  }
}

function scanPosterCandidates(rootDir, maxDepth = 3) {
  const results = [];
  const home = inferHomePrefix();
  const effectiveDepth = home && resolve(rootDir) === resolve(home) ? 1 : maxDepth;
  const skipDirs = new Set([
    ".git",
    "node_modules",
    ".next",
    "dist",
    "build",
    ".venv",
    "__pycache__",
    "Library",
    "Applications",
  ]);

  function walk(dir, depth) {
    if (depth > effectiveDepth) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!skipDirs.has(entry.name)) walk(full, depth + 1);
      } else if (entry.isFile() && /\.html?$/i.test(entry.name)) {
        if (isPosterHtml(full)) results.push(full);
      }
    }
  }

  walk(rootDir, 0);
  results.sort((a, b) => {
    const ar = toRelPath(a);
    const br = toRelPath(b);
    if (ar === "poster.html") return -1;
    if (br === "poster.html") return 1;
    return ar.localeCompare(br);
  });
  return results.slice(0, 40).map((p) => {
    const info = summarizePosterFile(p);
    return {
      path: info.path,
      size: info.size,
      headline: info.headline,
      variant: info.variant,
      hasPreview: info.hasPreview,
    };
  });
}

function collectPosterImages(posterHtml, posterDir) {
  const images = [];
  const seen = new Set();
  const blank = blankComments(posterHtml);
  for (const m of blank.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/gi)) {
    const rawSrc = decodeHtmlEntities(m[1]);
    if (!rawSrc || rawSrc.startsWith("data:") || /^[a-z]+:/i.test(rawSrc) || seen.has(rawSrc)) continue;
    seen.add(rawSrc);
    const resolved = resolve(posterDir, rawSrc);
    if (!isInside(activeRootDir, resolved) && !isInside(posterDir, resolved)) continue;
    if (!existsSync(resolved)) continue;
    try {
      const st = statSync(resolved);
      if (!st.isFile() || st.size > MAX_IMAGE_BYTES) continue;
      const ext = extname(resolved).toLowerCase();
      const mime = MIME_BY_EXT.get(ext);
      if (!mime) continue;
      const b64 = readFileSync(resolved).toString("base64");
      images.push({ src: rawSrc, dataUri: `data:${mime};base64,${b64}` });
    } catch {
      // Skip unreadable images; the UI checker will flag them.
    }
  }
  return images;
}

function sanitizePosterHtmlForDisk(posterHtml) {
  // Restore any data-orig-src back to src and remove transient editor attributes so disk HTML stays clean.
  let out = String(posterHtml ?? "");
  out = out.replace(/<img\b([^>]*)>/gi, (full, attrs) => {
    const origMatch = /\bdata-orig-src="([^"]*)"/i.exec(attrs);
    let cleaned = attrs
      .replace(/\s*\bdata-orig-src="[^"]*"/gi, "")
      .replace(/\s*\bcontenteditable(?:="[^"]*")?/gi, "");
    if (origMatch) {
      if (/\bsrc="[^"]*"/i.test(cleaned)) {
        cleaned = cleaned.replace(/\bsrc="[^"]*"/i, `src="${origMatch[1]}"`);
      } else {
        cleaned = ` src="${origMatch[1]}"${cleaned}`;
      }
    }
    return `<img${cleaned}>`;
  });
  out = out.replace(/\s*\bcontenteditable(?:="[^"]*")?/gi, "");
  out = out.replace(/\bclass="([^"]*)"/gi, (full, cls) => {
    const parts = cls
      .split(/\s+/)
      .filter((c) => c && c !== "picked");
    return `class="${parts.join(" ")}"`;
  });
  // Strip any inline zoom transform left on .poster root tag.
  out = out.replace(/^(<div\b[^>]*\bclass="[^"]*\bposter\b[^"]*"[^>]*>)/i, (openTag) =>
    openTag
      .replace(/\s*\bstyle="([^"]*)"/i, (_, st) => {
        const kept = st
          .split(";")
          .map((s) => s.trim())
          .filter((s) => s && !/^transform(?:-origin)?\s*:/i.test(s));
        return kept.length ? ` style="${kept.join(";")}"` : "";
      })
  );
  return out;
}

// Tool handlers
function handleShowPosterDrafts(args) {
  const rawFiles = Array.isArray(args?.files) ? args.files : [];
  if (!rawFiles.length) {
    throw new Error("Provide at least one draft HTML file path in `files`.");
  }
  const drafts = rawFiles.map((f) => {
    const expanded = expandHomeShortcut(f);
    const abs = isAbsolute(expanded) ? resolvePosterOrDirPath(f).abs : resolveWorkspacePath(f);
    if (!existsSync(abs)) {
      throw new Error(`Draft file not found: ${f}`);
    }
    allowedPreviewDirs.add(dirname(abs));
    const info = summarizePosterFile(abs);
    return {
      path: info.path,
      name: info.name,
      variant: info.variant,
      pitch: info.pitch,
      size: info.size,
      headline: info.headline,
      boxCount: info.boxCount,
      boxTitles: info.boxTitles,
      kpiCount: info.kpiCount,
      unsourcedKpiCount: info.unsourcedKpiCount,
      hasPreview: info.hasPreview,
      previewPath: info.previewPath,
    };
  });

  const summaryLines = drafts.map((d, i) => {
    const srcNote = d.unsourcedKpiCount ? `, ${d.unsourcedKpiCount} unsourced KPI(s)` : "";
    const prevNote = d.hasPreview ? `preview: ${d.previewPath}` : "no preview PNG yet";
    return `${i + 1}. ${d.variant} (${d.path}) — ${d.size}, ${d.boxCount} boxes, ${d.kpiCount} KPIs${srcNote} [${prevNote}]${d.pitch ? `\n   ${d.pitch}` : ""}`;
  });

  return {
    content: [
      {
        type: "text",
        text: `Loaded ${drafts.length} poster draft(s):\n${summaryLines.join("\n")}\n\nAsk the user which draft letter or combination they want to refine into poster.html.`,
      },
    ],
    structuredContent: {
      title: typeof args?.title === "string" && args.title.trim() ? args.title.trim() : "Poster drafts",
      drafts,
    },
  };
}

function handleOpenPosterStudio(args) {
  let targetPath = null;
  let targetInfo = null;

  if (typeof args?.path === "string" && args.path.trim()) {
    const expanded = expandHomeShortcut(args.path);
    if (isAbsolute(expanded)) {
      const target = resolvePosterOrDirPath(args.path);
      if (target.isDir) {
        activeRootDir = target.abs;
        allowedPreviewDirs.add(activeRootDir);
      } else {
        activeRootDir = dirname(target.abs);
        allowedPreviewDirs.add(activeRootDir);
        targetInfo = summarizePosterFile(target.abs);
        targetPath = targetInfo.path;
      }
    } else {
      const abs = resolveWorkspacePath(args.path);
      if (!existsSync(abs)) {
        throw new Error(`Poster file not found: ${args.path}`);
      }
      targetInfo = summarizePosterFile(abs);
      targetPath = targetInfo.path;
    }
  }

  const candidates = scanPosterCandidates(activeRootDir);
  if (!targetInfo) {
    const defaultPoster = join(activeRootDir, "poster.html");
    if (existsSync(defaultPoster) && isPosterHtml(defaultPoster)) {
      targetInfo = summarizePosterFile(defaultPoster);
      targetPath = targetInfo.path;
    }
  }

  const textSummary = targetInfo
    ? `Opened Poster Studio for ${targetInfo.path} (${targetInfo.size}, ${targetInfo.boxCount} boxes, ${targetInfo.kpiCount} KPIs). Edits made in Poster Studio are saved directly back to ${targetInfo.path}.`
    : candidates.length
      ? `Opened Poster Studio. Found ${candidates.length} poster file(s) in ${activeRootDir} (${candidates.map((c) => c.path).join(", ")}). Select one in Poster Studio or create a new poster.`
      : `Opened Poster Studio. No poster HTML files found yet in ${activeRootDir}; click New poster in Studio or ask the agent to draft one from your paper.`;

  return {
    content: [{ type: "text", text: textSummary }],
    structuredContent: {
      rootDir: activeRootDir,
      path: targetPath,
      poster: targetInfo,
      candidates,
    },
  };
}

function handleDraftsPreviewImage(args) {
  const abs = resolvePreviewImagePath(args?.path);
  if (!existsSync(abs)) {
    throw new Error(`Preview image not found: ${args?.path}`);
  }
  const st = statSync(abs);
  if (!st.isFile() || st.size > MAX_IMAGE_BYTES) {
    throw new Error(`Preview image exceeds size limit: ${args?.path}`);
  }
  const ext = extname(abs).toLowerCase();
  const mime = MIME_BY_EXT.get(ext) || "image/png";
  const dataUri = `data:${mime};base64,${readFileSync(abs).toString("base64")}`;
  return {
    content: [{ type: "text", text: `Loaded preview ${toRelPath(abs)} (${st.size} bytes).` }],
    structuredContent: {
      path: toRelPath(abs),
      dataUri,
    },
  };
}

function handleStudioListPosters() {
  const candidates = scanPosterCandidates(activeRootDir);
  return {
    content: [{ type: "text", text: `Found ${candidates.length} poster file(s) in ${activeRootDir}.` }],
    structuredContent: {
      rootDir: activeRootDir,
      candidates,
    },
  };
}

function handleStudioOpenPath(args) {
  const target = resolvePosterOrDirPath(args?.path);
  if (target.isDir) {
    activeRootDir = target.abs;
    allowedPreviewDirs.add(activeRootDir);
    const candidates = scanPosterCandidates(activeRootDir);
    const activePath = candidates[0]?.path || null;
    return {
      content: [{ type: "text", text: `Switched workspace folder to ${activeRootDir} (${candidates.length} poster files).` }],
      structuredContent: {
        rootDir: activeRootDir,
        candidates,
        activePath,
      },
    };
  }
  if (!isPosterHtml(target.abs)) {
    throw new Error(`Selected file does not look like an academic-poster HTML file: ${args?.path}`);
  }
  activeRootDir = dirname(target.abs);
  allowedPreviewDirs.add(activeRootDir);
  const candidates = scanPosterCandidates(activeRootDir);
  const activePath = toRelPath(target.abs);
  return {
    content: [{ type: "text", text: `Opened ${activePath} in ${activeRootDir}.` }],
    structuredContent: {
      rootDir: activeRootDir,
      candidates,
      activePath,
    },
  };
}

function handleStudioInitPoster(args) {
  const rawPath = typeof args?.path === "string" && args.path.trim() ? args.path.trim() : "poster.html";
  const abs = resolveWorkspacePath(rawPath);
  if (existsSync(abs)) {
    throw new Error(`${toRelPath(abs)} already exists; choose a different filename or open the existing file.`);
  }
  if (!existsSync(TEMPLATE_HTML)) {
    throw new Error("Plugin template.html is missing.");
  }
  mkdirSync(dirname(abs), { recursive: true });
  copyFileSync(TEMPLATE_HTML, abs);
  const info = summarizePosterFile(abs);
  return {
    content: [{ type: "text", text: `Created ${info.path} from template.` }],
    structuredContent: { rootDir: activeRootDir, path: info.path, poster: info },
  };
}

function handleStudioLoad(args) {
  const abs = resolveWorkspacePath(args?.path);
  if (!existsSync(abs)) {
    throw new Error(`Poster file not found: ${args?.path}`);
  }
  const st = statSync(abs);
  if (st.size > MAX_READ_BYTES) {
    throw new Error(`Poster file exceeds 8 MiB limit: ${args?.path}`);
  }
  const src = readFileSync(abs, "utf8");
  const { size, bodyStyle } = getBodyInfo(src);
  const posterEl = findBalancedElement(src, /<div\b[^>]*\bclass="[^"]*\bposter\b[^"]*"[^>]*>/i);
  if (!posterEl) {
    throw new Error(`Could not locate <div class="poster"> inside ${args?.path}`);
  }
  const styleCss = extractStyles(src);
  const images = collectPosterImages(posterEl.html, dirname(abs));
  const title = extractTitleTag(src);
  return {
    content: [{ type: "text", text: `Loaded ${toRelPath(abs)} (${size}).` }],
    structuredContent: {
      rootDir: activeRootDir,
      path: toRelPath(abs),
      absPath: abs,
      title,
      size,
      bodyStyle,
      styleCss,
      posterHtml: posterEl.html,
      images,
    },
  };
}

function handleStudioSave(args) {
  const abs = resolveWorkspacePath(args?.path);
  if (!existsSync(abs)) {
    throw new Error(`Poster file not found: ${args?.path}`);
  }
  const src = readFileSync(abs, "utf8");
  const blank = blankComments(src);
  const bodyMatch = /<body\b[^>]*>/i.exec(blank);
  if (!bodyMatch) {
    throw new Error(`Could not locate <body> tag in ${args?.path}`);
  }
  const origBodyTag = src.slice(bodyMatch.index, bodyMatch.index + bodyMatch[0].length);
  let newBodyTag = origBodyTag;
  if (typeof args?.size === "string" && /^A[01]-(?:portrait|landscape)$/.test(args.size)) {
    newBodyTag = setAttrInOpenTag(newBodyTag, "data-size", args.size);
  }
  if (typeof args?.bodyStyle === "string") {
    newBodyTag = setAttrInOpenTag(newBodyTag, "style", args.bodyStyle);
  }

  let updated = src.slice(0, bodyMatch.index) + newBodyTag + src.slice(bodyMatch.index + bodyMatch[0].length);
  if (typeof args?.posterHtml === "string" && args.posterHtml.trim()) {
    const posterSpan = findBalancedElement(updated, /<div\b[^>]*\bclass="[^"]*\bposter\b[^"]*"[^>]*>/i);
    if (!posterSpan) {
      throw new Error(`Could not locate <div class="poster"> inside ${args?.path}`);
    }
    const cleanPosterHtml = sanitizePosterHtmlForDisk(args.posterHtml);
    updated = updated.slice(0, posterSpan.start) + cleanPosterHtml + updated.slice(posterSpan.end);
  }

  writeFileSync(abs, updated, "utf8");
  const summary = summarizePosterFile(abs);
  return {
    content: [{ type: "text", text: `Saved changes to ${summary.path}.` }],
    structuredContent: {
      saved: true,
      path: summary.path,
      size: summary.size,
      bytes: Buffer.byteLength(updated, "utf8"),
    },
  };
}

function handleStudioExportPdf(args) {
  const abs = resolveWorkspacePath(args?.path);
  if (!existsSync(abs)) {
    throw new Error(`Poster file not found: ${args?.path}`);
  }
  if (!existsSync(RENDER_SCRIPT)) {
    throw new Error("Plugin render.mjs script is missing.");
  }
  const run = spawnSync(process.execPath, [RENDER_SCRIPT, abs, "--keep-layout", "--json"], {
    cwd: dirname(abs),
    encoding: "utf8",
    timeout: 60000,
  });
  let parsed = null;
  try {
    parsed = JSON.parse(run.stdout || "");
  } catch {
    parsed = null;
  }
  const sandboxBlocked = run.status === 2;
  const ok = run.status === 0 && Boolean(parsed);
  const relFile = toRelPath(abs);
  const cliCommand = `node "${RENDER_SCRIPT}" "${abs}" --keep-layout`;
  const files = Array.isArray(parsed?.files) ? parsed.files : [];
  const pdfPath = files.find((f) => /\.pdf$/i.test(f)) || null;
  const pngPath = files.find((f) => /\.png$/i.test(f)) || null;

  let text;
  if (ok) {
    text = `Exported PDF and preview for ${relFile}: ${files.map((f) => toRelPath(f)).join(", ")}`;
  } else if (sandboxBlocked) {
    text = `Browser launch was blocked by the sandbox. Ask the agent to run the export command outside the sandbox:\n${cliCommand}`;
  } else {
    text = `Poster check reported issues for ${relFile}. Review the report in Studio or run:\n${cliCommand}`;
  }

  return {
    content: [{ type: "text", text }],
    structuredContent: {
      ok,
      exitCode: run.status ?? 2,
      sandboxBlocked,
      cliCommand,
      pdfPath,
      pngPath,
      stderr: (run.stderr || "").trim().slice(0, 800),
      result: parsed,
    },
  };
}

const TOOL_SPECS = [
  {
    name: "show_poster_drafts",
    description:
      "Display 2 to 5 rendered poster drafts side by side in an interactive comparison card so the user can inspect previews, layout metadata, and pick or combine drafts.",
    inputSchema: {
      type: "object",
      properties: {
        files: {
          type: "array",
          items: { type: "string" },
          minItems: 1,
          description: "Paths to draft poster HTML files (for example drafts/a-story.html).",
        },
        title: {
          type: "string",
          description: "Optional heading shown above the draft cards.",
        },
      },
      required: ["files"],
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    uiMeta: {
      ui: {
        resourceUri: DRAFTS_URI,
        visibility: ["model", "app"],
      },
    },
    appOnly: false,
    run: handleShowPosterDrafts,
  },
  {
    name: "open_poster_studio",
    description:
      "Open the interactive Academic Poster Studio beside the chat to visually edit poster text, swap boxes, resize rows and columns, change palette colours, inspect evidence traceability, and export PDF.",
    inputSchema: {
      type: "object",
      properties: {
        path: {
          type: "string",
          description: "Path to the poster HTML file (e.g. poster.html). Omit to browse existing posters or create one.",
        },
      },
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    uiMeta: {
      ui: {
        resourceUri: STUDIO_URI,
        visibility: ["model", "app"],
      },
      "com.google.antigravity/ui": {
        entrypoints: [
          { type: "aux_pane", title: "Poster Studio" },
          { type: "global", title: "Poster Studio" },
        ],
      },
    },
    appOnly: false,
    run: handleOpenPosterStudio,
  },
  {
    name: "drafts_preview_image",
    description: "Load a draft preview PNG image as a data URI for the Drafts UI.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string" },
      },
      required: ["path"],
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    uiMeta: { ui: { visibility: ["app"] } },
    appOnly: true,
    run: handleDraftsPreviewImage,
  },
  {
    name: "studio_list_posters",
    description: "List poster HTML files in the current workspace for the Studio UI.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    uiMeta: { ui: { visibility: ["app"] } },
    appOnly: true,
    run: handleStudioListPosters,
  },
  {
    name: "studio_open_path",
    description: "Switch the active workspace folder or open a poster HTML file by path.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string" },
      },
      required: ["path"],
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    uiMeta: { ui: { visibility: ["app"] } },
    appOnly: true,
    run: handleStudioOpenPath,
  },
  {
    name: "studio_init_poster",
    description: "Initialize a new poster HTML file from template.html.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string" },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    uiMeta: { ui: { visibility: ["app"] } },
    appOnly: true,
    run: handleStudioInitPoster,
  },
  {
    name: "studio_load",
    description: "Load a poster HTML file, CSS rules, and bundled figures for the Poster Studio UI.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string" },
      },
      required: ["path"],
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    uiMeta: { ui: { visibility: ["app"] } },
    appOnly: true,
    run: handleStudioLoad,
  },
  {
    name: "studio_save",
    description: "Save edited poster content, board size, and layout variables back to disk.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string" },
        size: { type: "string" },
        bodyStyle: { type: "string" },
        posterHtml: { type: "string" },
      },
      required: ["path"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    uiMeta: { ui: { visibility: ["app"] } },
    appOnly: true,
    run: handleStudioSave,
  },
  {
    name: "studio_export_pdf",
    description: "Run render.mjs --keep-layout --json on the poster file to export PDF and preview PNG.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string" },
      },
      required: ["path"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    uiMeta: { ui: { visibility: ["app"] } },
    appOnly: true,
    run: handleStudioExportPdf,
  },
];

const TOOLS_BY_NAME = new Map(TOOL_SPECS.map((t) => [t.name, t]));

const RESOURCES = [
  {
    uri: DRAFTS_URI,
    name: "poster_drafts",
    description: "Interactive poster drafts gallery and selector",
    mimeType: RESOURCE_MIME_TYPE,
    file: join(UI_DIR, "drafts.html"),
    prefersBorder: true,
  },
  {
    uri: STUDIO_URI,
    name: "poster_studio",
    description: "Interactive academic poster studio and evidence checker",
    mimeType: RESOURCE_MIME_TYPE,
    file: join(UI_DIR, "studio.html"),
    prefersBorder: false,
  },
];

const RESOURCES_BY_URI = new Map(RESOURCES.map((r) => [r.uri, r]));

function sendMessage(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

function sendResult(id, result) {
  sendMessage({ jsonrpc: "2.0", id, result });
}

function sendError(id, code, message) {
  sendMessage({ jsonrpc: "2.0", id, error: { code, message } });
}

function handleRequest(req) {
  if (!req || typeof req !== "object") return;
  const hasId = req.id !== undefined && req.id !== null;
  const method = req.method;
  const params = req.params || {};

  // Ignore notifications that carry no id.
  if (!hasId) {
    return;
  }

  try {
    switch (method) {
      case "initialize": {
        const uiCap = params?.capabilities?.extensions?.["io.modelcontextprotocol/ui"];
        clientSupportsUi = Boolean(
          uiCap && (!Array.isArray(uiCap.mimeTypes) || uiCap.mimeTypes.includes(RESOURCE_MIME_TYPE))
        );
        sendResult(req.id, {
          protocolVersion:
            typeof params?.protocolVersion === "string" && params.protocolVersion
              ? params.protocolVersion
              : "2025-03-26",
          capabilities: {
            tools: { listChanged: false },
            resources: { listChanged: false },
          },
          serverInfo: {
            name: SERVER_NAME,
            version: SERVER_VERSION,
          },
        });
        return;
      }
      case "ping": {
        sendResult(req.id, {});
        return;
      }
      case "resources/list": {
        sendResult(req.id, {
          resources: RESOURCES.map((r) => ({
            uri: r.uri,
            name: r.name,
            description: r.description,
            mimeType: r.mimeType,
          })),
        });
        return;
      }
      case "resources/read": {
        const uri = params?.uri;
        const res = RESOURCES_BY_URI.get(uri);
        if (!res) {
          sendError(req.id, -32602, `Unknown resource URI: ${uri}`);
          return;
        }
        const html = readFileSync(res.file, "utf8");
        sendResult(req.id, {
          contents: [
            {
              uri: res.uri,
              mimeType: res.mimeType,
              text: html,
              _meta: {
                ui: {
                  csp: {},
                  prefersBorder: res.prefersBorder,
                },
              },
            },
          ],
        });
        return;
      }
      case "tools/list": {
        const visible = TOOL_SPECS.filter((t) => clientSupportsUi || !t.appOnly).map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
          annotations: t.annotations,
          ...(clientSupportsUi ? { _meta: t.uiMeta } : {}),
        }));
        sendResult(req.id, { tools: visible });
        return;
      }
      case "tools/call": {
        const name = params?.name;
        const spec = TOOLS_BY_NAME.get(name);
        if (!spec) {
          sendError(req.id, -32602, `Unknown tool: ${name}`);
          return;
        }
        try {
          const out = spec.run(params?.arguments || {});
          sendResult(req.id, out);
        } catch (err) {
          sendResult(req.id, {
            isError: true,
            content: [{ type: "text", text: err instanceof Error ? err.message : String(err) }],
          });
        }
        return;
      }
      default: {
        sendError(req.id, -32601, `Method not found: ${method}`);
      }
    }
  } catch (err) {
    sendError(req.id, -32603, err instanceof Error ? err.message : String(err));
  }
}

let pendingBuffer = Buffer.alloc(0);
process.stdin.on("data", (chunk) => {
  pendingBuffer = Buffer.concat([pendingBuffer, chunk]);
  while (true) {
    const nl = pendingBuffer.indexOf(0x0a);
    if (nl === -1) break;
    const line = pendingBuffer.subarray(0, nl).toString("utf8").replace(/\r$/, "").trim();
    pendingBuffer = pendingBuffer.subarray(nl + 1);
    if (!line) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    handleRequest(parsed);
  }
});

process.stdin.on("end", () => {
  process.exit(0);
});
