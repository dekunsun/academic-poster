#!/usr/bin/env python3
"""Build and check the ZIP for the OpenAI plugin directory (Codex / ChatGPT).

Usage, from the repository root:  python3 scripts/package-openai.py
Writes dist/academic-poster-<version>-openai.zip.

The ZIP holds the plugin folder (plugins/academic-poster/) at its root: plugin.json (Agent Plugins 1.0.0, with
OpenAI's settings under extensions."com.openai"), skills/, the icons the manifest names, LICENSE and README.md.
Claude Code's manifest (.claude-plugin/) stays out of it.

The checks follow OpenAI's submission and submission-errors pages as read on 2026-12-17
(developers.openai.com/plugins/deploy/submission, /submission-errors). Where the pages disagree, the stricter
limit is used. Passing here does not mean the upload passes: the portal runs its own checks and a skill scan.
"""
import json
import re
import sys
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROOT = REPO / "plugins" / "academic-poster"
CATEGORIES = {"Productivity", "Creativity", "Developer Tools", "Business & Operations", "Data & Analytics",
              "Communication", "Education & Research", "Security", "Finance", "Healthcare", "Travel",
              "Entertainment", "Other"}
errors = []


def check(ok, message):
    if not ok:
        errors.append(message)


def frontmatter(text):
    m = re.match(r"^---\n(.*?)\n---\n(.*)$", text, re.S)
    if not m:
        return None, ""
    fields = dict(re.findall(r"^([A-Za-z0-9_-]+):[ \t]*(.*)$", m.group(1), re.M))
    return fields, m.group(2)


def svg_is_square(path):
    head = path.read_text(encoding="utf-8")[:2000]
    vb = re.search(r'viewBox="\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)\s*"', head)
    w, h = re.search(r'\bwidth="([\d.]+)"', head), re.search(r'\bheight="([\d.]+)"', head)
    if vb:
        vw, vh = float(vb.group(3)), float(vb.group(4))
        return vw == vh and vw >= 48
    return bool(w and h) and w.group(1) == h.group(1) and float(w.group(1)) >= 48


manifest = json.loads((ROOT / "plugin.json").read_text())
ui = manifest.get("extensions", {}).get("com.openai", {}).get("interface", {})

# Package identity
check(manifest.get("$schema") == "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json", "$schema is not Agent Plugins 1.0.0")
name = manifest.get("name", "")
check(re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", name) and len(name) <= 64, f"name {name!r}: lowercase letters, digits, single hyphens, at most 64")
check(re.fullmatch(r"\d+\.\d+\.\d+", manifest.get("version", "")), "version must be semver x.y.z")
check(0 < len(manifest.get("description", "")) <= 1024, "description: 1 to 1,024 characters")
author = manifest.get("author", {})
check(0 < len(author.get("name", "")) <= 120, "author.name: 1 to 120 characters")
check(author.get("url", "https://").startswith("https://"), "author.url must be https")

# Listing
for key, limit in [("displayName", 30), ("shortDescription", 30), ("longDescription", 4000), ("developerName", 80)]:
    value = ui.get(key, "")
    one_line = key == "longDescription" or "\n" not in value
    check(0 < len(value) <= limit and one_line, f"interface.{key}: required, one line, at most {limit} characters")
check(ui.get("category") in CATEGORIES, f"interface.category {ui.get('category')!r} is not an allowed category")
caps = ui.get("capabilities")
check(isinstance(caps, list) and len(caps) <= 20 and all(0 < len(c) <= 120 and "\n" not in c for c in caps),
      "interface.capabilities: a list of at most 20 one-line labels of at most 120 characters")
prompts = ui.get("defaultPrompt", [])
prompts = [prompts] if isinstance(prompts, str) else prompts
check(len(prompts) <= 3 and len(set(prompts)) == len(prompts), "interface.defaultPrompt: at most 3, unique")
for p in prompts:
    check(0 < len(p) <= 128 and "\n" not in p and "@" not in p, f"defaultPrompt {p!r}: one line, at most 128, no @mention")
for key in ("websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL"):
    if key in ui:
        check(ui[key].startswith("https://"), f"interface.{key} must be https")
for key in ("brandColor", "brandColorDark"):
    if key in ui:
        check(re.fullmatch(r"#[0-9A-Fa-f]{6}", ui[key]), f"interface.{key} must be #RRGGBB")

icons = []
for key in ("logo", "composerIcon", "logoDark", "composerIconDark"):
    if key not in ui:
        check(key not in ("logo", "composerIcon"), f"interface.{key} is required")
        continue
    rel = ui[key]
    check(rel.startswith("./"), f"interface.{key} must be a ./ path")
    path = ROOT / rel
    if not path.is_file():
        errors.append(f"interface.{key}: {rel} not found")
        continue
    check(path.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp", ".svg"}, f"{rel}: not PNG, JPEG, WebP or SVG")
    check(path.stat().st_size <= 5 * 1024 * 1024, f"{rel}: over 5 MiB")
    if path.suffix.lower() == ".png":
        import struct
        head = path.read_bytes()[:24]
        w, h = struct.unpack(">II", head[16:24]) if head[:8] == b"\x89PNG\r\n\x1a\n" else (0, 1)
        check(w == h and 48 <= w <= 4096, f"{rel}: a PNG icon must be square, 48 to 4096 px ({w}x{h})")
    if path.suffix.lower() == ".svg":
        check(svg_is_square(path), f"{rel}: needs a square numeric viewBox (or width and height) of at least 48")
    icons.append(path)

# Skills
skills = sorted(p for p in (ROOT / "skills").iterdir() if p.is_dir())
check(skills, "no skills")
for d in skills:
    check(not d.name.startswith("."), f"skills/{d.name}: a skill folder must not start with '.'")
    f = d / "SKILL.md"
    if not f.is_file():
        errors.append(f"skills/{d.name}/SKILL.md is missing")
        continue
    fields, body = frontmatter(f.read_text(encoding="utf-8"))
    if fields is None:
        errors.append(f"skills/{d.name}/SKILL.md has no YAML front matter")
        continue
    check(fields.get("name") == d.name, f"skills/{d.name}: name does not match its folder")
    check(0 < len(fields.get("description", "")) <= 1024, f"skills/{d.name}: description 1 to 1,024 characters")
    check(len(f"{name}:{d.name}") <= 64, f"skills/{d.name}: plugin:skill name over 64 characters")
    check(body.strip() != "", f"skills/{d.name}: SKILL.md body is empty")

# Assemble
files = [ROOT / "plugin.json", ROOT / "LICENSE", ROOT / "README.md", *icons]
files += sorted(p for d in skills for p in d.rglob("*") if p.is_file())
files = list(dict.fromkeys(files))  # logo and composerIcon may be the same file
for p in files:
    rel = p.relative_to(ROOT).as_posix()
    check(not p.is_symlink(), f"{rel}: symlinks are not allowed")
    check(rel.count("/") < 20, f"{rel}: deeper than 20 segments")
    check(not any(part.startswith(".") for part in rel.split("/")), f"{rel}: hidden path")
lowered = [p.relative_to(ROOT).as_posix().lower() for p in files]
check(len(set(lowered)) == len(lowered), "two paths differ only by case")
check(len(files) <= 5000, "more than 5,000 entries")

if errors:
    print("\n".join(f"✗ {e}" for e in errors), file=sys.stderr)
    sys.exit(1)

out = REPO / "dist" / f"{name}-{manifest['version']}-openai.zip"
out.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for p in files:
        z.write(p, p.relative_to(ROOT).as_posix())
size = out.stat().st_size
if size > 100 * 1024 * 1024:
    sys.exit(f"✗ {out.name} is over 100 MB")
print(f"✓ {out.relative_to(REPO)}: {len(files)} files, {size / 1024:.0f} KB, {len(skills)} skills")
