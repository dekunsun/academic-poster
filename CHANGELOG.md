# Changelog

The version is the same in both manifests, `plugins/academic-poster/.claude-plugin/plugin.json` and `plugins/academic-poster/plugin.json`.

## 1.5.2 - not released yet

- Fixed: when nothing could be rendered (no browser, or its sandbox refused), `render.mjs` still ended with "LAYOUT AND PRINT CHECKS PASS". It now says `NOT VERIFIED`, how many checks did not run, and that no PDF was made. When single checks are left out, such as the print size with `--no-pdf`, it names them. The list above that line and the exit code were right before, and are unchanged. This affects every earlier version.
- The plugin's own README says where to install Playwright.
- Security problems can be reported privately on GitHub; `SECURITY.md` says how.

## 1.5.1 - 2026-12-28

On `main` since this date; no GitHub release.


Security fixes to 1.5.0 only. 1.5.0 and earlier are affected: update before you work on files that came from someone else. The evidence check (`claims.mjs`) is unchanged.

**Security**
- The check that refuses posters with active content reads the file the way a browser does, comments and styles included, and the security policy is always first in the head. A poster must start with doctype, `<html>` and `<head>`.
- Playwright, `jsqr` and `pngjs` are no longer loaded from the current folder, the poster's folder or a project the plugin is installed in. **If you installed them there, install them again:** `npm install --prefix ~/.academic-poster playwright jsqr pngjs`, then `npm exec --prefix ~/.academic-poster -- playwright install chromium`. The second command is needed even if you had a browser: each Playwright version looks for its own. A `NODE_PATH` with a relative entry is refused.
- A browser that starts with its sandbox off is refused, or reported as `browserSandbox: false` with `--allow-unsandboxed`.
- `--portable` embeds only image files from the poster's folder. LaTeX figures outside the named folder are listed, not copied: name the folder that holds both. An image named on the command line that is a link to a file outside its folder is refused. `file:` addresses on another computer are not opened.
- Rendering, looks, drafts, tables and figures: a link in the output folder under the name of a result is replaced, not followed, and only draft files of the same poster are cleared. Not covered: an output folder that is itself a link, and `claims.mjs --accept-edits` on a `poster.html` that is a link. Both write to the place the link points to.
- A file with very many unclosed tags is refused instead of read for minutes.

## 1.5.0 - 2026-12-24

**Evidence check**
- Fixed: numbers beside Chinese, Japanese or Korean text were never checked (`准确率达到95.3%`, `共纳入128名患者`), full-width digits included. This affects every earlier version: check a
  Chinese, Japanese or Korean poster made with one of them again.
- Fixed: the upper end of a range (`85-93%`, `85%至93%`) was not checked.
- Fixed: LaTeX numbers in a source (`45\%`, `8{,}000`, `$3.5\times10^{-9}$`) could not be verified.
- Numbers written against a unit are checked (`500ms`, `300K`); names such as `4K`, `5G`, `7B` and `ImageNet 21K` stay out. Not checked when joined, because they are also names: G, T, A, B, M, D, F, S, L, C, N, J, k, d, m, pm, in.
- A bare number supports a quoted percentage when the poster shows the `%` beside the tag or in the head of the table column or row.
- `"decimals": -1` in a derived claim rounds to tens; it used to crash.

**Layout**
- Fixed: automatic layout could settle on a collapsed figure or an overflow.
- Fixed: laying an unchanged poster out again could change it.
- Text printed over other text counts as `overflow`.
- New advice: a header over 25% of the page height; lettering under 12 pt in SVG figures. Expect more `figure-size` advice, and about 13% more render time.

## 1.4.0 - 2026-12-23

Not released on its own; part of 1.5.0.
- Automatic layout keeps a layout that already fits. Blank blocks inside panels are measured. `--keep-order` for presets and looks.
- New: `tables.mjs` writes a paper's tables as rows of cells for claims to cite.
- One-page PDF figures in a workspace are drawn as SVG and PNG. Untagged numbers that pass only because a claim has the same value are listed.

## 1.3.0 - 2026-12-23

- No environment variables are read: `--allow-unsandboxed` and `settings.mjs --file` replace them. No `#!` lines, no use of the system's temporary folder.
- The poster's "key finding" is the "main finding" (`.node.main`). New figure region detection at 600 dpi. Scores for every look.
