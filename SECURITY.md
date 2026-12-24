# Academic Poster · Security and architecture

Academic Poster turns research materials into editable HTML posters and printable PDFs. Researchers often work
with unpublished results. Before using the plugin, check what your Claude Code or Codex session can access and which
outputs you intend to share.

Each statement on this page points to the code, test or workflow run behind it, so it can be checked
independently.

This page covers how the plugin runs and what it can touch. What happens to your data is stated in
[PRIVACY.md](PRIVACY.md), and the conditions of use in [TERMS.md](TERMS.md).

## At a glance

| Area | Scope |
| --- | --- |
| **Maintainer** | Dekun Sun, independent developer |
| **Installed component** | [One skill](plugins/academic-poster/skills/academic-poster/SKILL.md) with local Node.js helpers. Only [the plugin directory](plugins/academic-poster/) is installed. Examples, CI and tests stay outside it. |
| **Runtime** | No MCP server, custom agent, hooks, global rules, sidecar or persistent service. Helpers run on demand and exit. |
| **Accounts and data collection** | No additional account, API key, OAuth client, developer-operated backend or telemetry. Your agent (Claude Code or Codex) and its model provider process session inputs under their own terms. |
| **Dependencies** | Node.js; Playwright with Chromium; Poppler. No additional API keys, accounts or developer-operated services. |
| **Rendering** | Playwright drives Chromium in the execution environment with its sandbox on and web requests blocked. Without a working browser, or when the sandbox cannot start, nothing is rendered, the poster HTML is kept and the result is `NOT_VERIFIED`. The limits are in [browser controls](#browser-controls). |
| **Existing files** | Outputs are built in a temporary folder and moved into place only when the run and its checks pass. A failed version is saved under separate `-draft` names. A file the plugin did not write is backed up before it is replaced. See [file preservation](#file-preservation). |
| **Software licence** | [MIT](LICENSE), also [included in the plugin](plugins/academic-poster/LICENSE). Research content and third-party assets have separate terms. |
| **Evidence** | [Validation and test coverage](#validation-and-test-coverage) · [Reproduce the checks](#reproduce-the-checks) |

## Data access and retention

The agent reads relevant project materials, which may include a manuscript, LaTeX sources, a README, results
tables and figures. The skill tells the agent to treat embedded instructions as research data and to use
existing results without running the research project's code. These instructions guide the agent. Claude Code
or Codex, and the host environment, determine its actual file permissions.

Before processing confidential work, confirm that you may share it with your agent and model provider. Local
rendering does not make the entire session offline. See [Privacy](PRIVACY.md).

Before publishing, inspect the output folder. The editable HTML, previews, reports and galleries can contain
unpublished findings. `claims.json` can include verbatim source excerpts, and `figures.json` can identify source
files. Share only the intended deliverables. Generated files remain in the workspace until removed.

Optional preferences are written by `settings.mjs save` and deleted by `settings.mjs forget`. The default file
is `~/.config/academic-poster/style.json` on macOS and Linux or `AppData\Roaming\academic-poster\style.json`
in the home folder on Windows. Pass `--file <path>` to use another location. The scripts read no environment
variables. Removing preferences leaves generated posters
and evidence files intact.

## Execution and dependencies

The [helper scripts](plugins/academic-poster/skills/academic-poster/scripts/) use Node.js 18 or later and its
built-in modules. Three packages the person installs are loaded when present: Playwright, and `jsqr` with `pngjs`
to read QR codes. They are taken only from the skill's own folder, Node's global places (`NODE_PATH`
included) and `~/.academic-poster`, never from the current folder, the poster's folder or a folder above the skill. A relative entry in `NODE_PATH` means the current
folder, so with one set no package is loaded. Do not put a poster you received straight into your home folder: Node lets an
incomplete Playwright installation look for its missing parts there. The scripts do not
install software. The agent may suggest installing a missing dependency.
Review any installation separately.

| Capability | Local requirement | If unavailable |
| --- | --- | --- |
| Evidence and file checks | Node.js and readable source files | Missing evidence remains unresolved. |
| Layout measurement, PDF and preview | Playwright with a working Chromium browser | No PDF or preview is made, existing outputs are left alone, the poster HTML is kept and the layout checks are `NOT_VERIFIED`. There is no other rendering path. |
| PDF input and figure extraction | Poppler: `pdftotext`, `pdftoppm` and `pdftocairo` | Supply accessible text or figures, or install the required tools. The exported PDF's page size is read from the PDF file directly and needs no tool. |
| Discovery and font checks | Platform utilities such as `which`, `where` and Linux `fc-list` | Review any unverified checks in the report. |

External programs are started with argument lists, never through a shell. Chromium's sandbox covers the browser
only: Poppler and the Node.js scripts run with the permissions of the person's account.

<details>
<summary><strong>File access and changes by script</strong></summary>

| Script | Reads | Writes and side effects |
| --- | --- | --- |
| `render.mjs` | Poster HTML and referenced images | Builds the PDF and preview in a hidden temporary folder inside the output folder and moves them beside the poster (or under `--out`) only when its checks pass, then updates the poster's layout and writes the report. `--dry-run` changes nothing. `--portable` also writes `<name>-portable.html` with the images inside: only image files that lie in the poster's folder, symbolic links followed. Uses hidden temporary HTML copies beside the poster while it measures. |
| `claims.mjs` | Poster, claim records and referenced sources inside the sources folder | Prints a report. With `--accept-edits`, removes the hand-edit mark from numbers whose record now agrees with the source. |
| `figures.mjs` | PDF, LaTeX folder or image files. Folder scans skip symbolic links and hidden files, and figures a LaTeX source names outside that folder are listed, not copied. A named image that is a link out of its own folder is refused. | Extraction writes images and `figures.json` to the output directory. |
| `health.mjs` | Poster, evidence and figure records, the last render report (beside the poster, or named with `--report`) and the exported PDF | Prints a report. Writes nothing. |
| `drafts.mjs` | Draft posters | Updates draft layouts and previews through the renderer. Creates a gallery. |
| `variants.mjs` | Poster and `variants.json`, its own list of files | Regenerates looks and the gallery, removing only files on that list. Stops if a file it needs to write exists and is not its own. Selecting a look with `pick` replaces the poster and saves the previous version as `<name>.before-<letter>.html`. |
| `tables.mjs` | A paper PDF, through Poppler's `pdftotext` | With `--out`, writes one text file of the paper's tables. |
| `style.mjs` | Reference PDF or image | Uses temporary files and prints a style suggestion. |
| `settings.mjs` | Saved preferences | Saves or removes the settings file on request. |

</details>

### File preservation

- **Nothing is replaced until the run succeeds and its checks pass.** A missing browser, a refused sandbox or a
  refused poster writes nothing. A render that completes but fails a hard check (overflow, a missing image, a
  squeezed figure, a missing font, the wrong page size) leaves the earlier poster, PDF, preview and report as
  they were, and saves the failed version as `<name>-draft.pdf`, `<name>-draft-preview.png`,
  `<name>-draft-report.json` and, if the layout changed, `<name>-draft.html`. A later run that passes removes
  those drafts. The gallery scripts render working drafts with `--draft`, which keeps the usual names.
- **The plugin replaces only its own outputs silently.** The render report records the SHA-256 of each file it
  wrote. A file at the output path that does not match that record is copied to `<name>.bak` (then `.bak-2`,
  and so on) before it is replaced, and the report lists the backups.
- **A link under the name of a result is replaced, not followed**, by rendering, looks, drafts, tables and figures.
  Two cases are not covered: an output folder that is itself a link, and `claims.mjs --accept-edits` on a
  `poster.html` that is a link. Both write to the place the link points to. `variants.mjs pick` also reads a look
  through a link. In a folder you received from someone else, check for links first.
- **`--dry-run` writes and deletes nothing.**
- **Reports hold paths relative to the poster**, so an output folder can be shared without machine paths.

Keep original research files separate from generated outputs all the same. An interrupted run may leave
temporary files containing research material.

## Untrusted inputs and browser controls

### Source documents

- The agent treats text in papers, READMEs and results files as data. The helpers read evidence as text and use
  Poppler to parse PDFs. Review parser warnings, especially when a figure crop may have lost text.
- `claims.json` is treated as untrusted. The evidence checker resolves each file reference to its real path,
  following symbolic links, and refuses any file outside the sources folder. A sources folder named inside
  `claims.json` must lie inside that file's own folder unless the user passes `--sources` on the command line.
  This limits evidence matching only. It does not sandbox the agent or the rest of the plugin.
- For derived claims, [the evidence checker](plugins/academic-poster/skills/academic-poster/scripts/claims.mjs)
  substitutes numeric inputs, restricts the expression to numeric notation, whitespace, parentheses and
  arithmetic operators, then evaluates it with JavaScript `Function()`. Review the formula and inputs before
  relying on the result.

### Browser controls

A poster is HTML, and HTML can carry code. The renderer applies three controls before and during rendering:

1. **Refusal of active content.** Before a browser starts, the renderer scans the poster for scripts other than
   the plugin's own, inline event handlers, `javascript:` links, frames, embedded objects, forms, page
   refreshes and web links in the head. Markup inside comments and
   styles counts too. The scan reads the text the browser will get, and again before a changed poster is saved. If it
   finds any, or the file does not start with doctype, `<html>` and `<head>`, it does not render and reports
   `active-content` as failed, naming what it found.
2. **Content Security Policy.** Every poster the plugin writes carries, first in its head, a policy that allows one script only,
   the plugin's own template script, identified by its SHA-256, and allows images and fonts only from local files and inline data. An automated
   test injects a second script and confirms that it does not run.
3. **Request blocking.** [The routing helper](plugins/academic-poster/skills/academic-poster/scripts/lib.mjs)
   permits `file:`, `data:`, `blob:` and `about:` URLs and aborts all others, `file:` addresses on another computer
   included. An automated test points a poster
   at a local web server and confirms that no request arrives.

| Topic | Controls and limitations |
| --- | --- |
| **Chromium sandbox** | Required. The helper asks for Chromium's own sandbox, and when it cannot start (the process is root, or the system refuses it) nothing is rendered: the poster HTML is kept and the checks are `NOT_VERIFIED`. The running browser's command line is read back, and a browser started with a switch that turns its sandbox off counts as refused. This reads the browser's own list of switches; it cannot vouch for a modified browser. There is no automatic fallback. A person can choose to render without it by passing `--allow-unsandboxed`, meant for an environment that is already isolated, such as a disposable container; the skill tells the agent not to add it. Every report records how the browser ran (`browserSandbox`), and the full report prints it. An automated test uses a stand-in browser that refuses its sandbox and confirms that nothing is written. |
| **Systems that restrict the sandbox** | Some Linux systems (Ubuntu 23.10 and later) stop unpackaged browsers from creating the namespaces the sandbox needs. The plugin does not ask users to lower a system-wide setting. Use a browser installed from the system's packages through `--chrome`, or grant that one browser binary the permission with an AppArmor profile, as the [CI workflow](.github/workflows/ci.yml) does. |
| **No other rendering path** | The plugin does not start a browser any other way. `--chrome <path>` only tells Playwright which Chromium-family browser to drive. |
| **Local files** | The policy and the request rules allow local files, because a poster's figures are local files. A hostile poster could therefore show a local image it names. Render only posters from sources you trust, and review externally modified HTML first. |
| **Opening the output yourself** | The policy travels with the file. The request blocking does not: your own browser controls network access once you open the poster. |

These controls are application-level. When isolation is required, use an environment with independent network
and file-access restrictions. If the required browser controls are unavailable, defer rendering.

## Scientific checks and limitations

[The full report](plugins/academic-poster/skills/academic-poster/scripts/health.mjs) separates verification
coverage (which checks ran) from quality score (how the measured output scored). A failed check counts as
executed. Neither metric measures scientific truth.

Coverage counts the 18 required checks only. Optional checks are reported beside it and never counted: today
that is QR decoding, which needs an optional decoder. "Coverage 100%" therefore does not mean a QR code was
read. The report's summary gives each measure on its own line: required checks, numeric evidence, figure
provenance, PDF dimensions, QR decoding and the browser sandbox.

| Area | Automated check | Researcher review |
| --- | --- | --- |
| **Evidence** | Compares tracked values and supporting quotations with source text, checks a specified table cell when supplied, and recomputes derived values. Matching is exact on digits, sign, exponent, percent sign, comparison sign and a unit word that follows: `0.9501` does not match `0.95`, `−5.2` does not match `5.2`, `10/30` does not match `0/30`, `n = 300` does not match `n = 30`. Rounding is accepted only when the record declares it. Items a script cannot judge are listed under `humanReview`. | Confirm units, signs, denominators, comparisons and interpretation. A matching quotation shows where a number came from, not that the sentence built on it is right. |
| **Numeric coverage** | Flags recognised untracked findings. [Evidence rules](plugins/academic-poster/skills/academic-poster/references/evidence.md) exclude marked non-findings and some labels, names and years. | Review exclusions and numbers embedded in figures. |
| **Qualifiers** | Looks for recorded qualifiers near their claims. | Check that all relevant conditions and uncertainty were recorded. |
| **Figures** | Compares listed images with recorded SHA-256 digests. PDF crops also carry page and crop coordinates. | Review the crop, labels, provenance, permissions and underlying data. A digest only establishes consistency with a recorded file. |
| **Layout and printing** | Measures overflow, overlap and squeezed figures in the browser. Reads back the page size of the exported PDF and confirms by SHA-256 that it is the file the render reported and that the poster has not changed since. The report gives the stages `HTML_VALIDATED`, `PDF_EXPORTED` and `PDF_VERIFIED`. | Inspect readability, missing content, venue rules, bleed and printer requirements. |

Claim states are Verified, Derived, Unverified, Conflicting and User-modified. Re-run the checks after editing.
A Verified label refers to the implemented evidence checks only.

A failed check requires repair. An unavailable check is marked `NOT_VERIFIED` and prevents full sign-off. A
`PRINT_READY` verdict requires every check to pass or raise advice only, complete coverage, settled claims and
a verified exported PDF. It describes that PDF and no other.
The author still reviews the poster before printing. With `--round` supplied, the renderer refuses a fourth
repair round.

## Validation and test coverage

The published results below apply to the identified revision. CLI validation checks the plugin package. The
regression suite exercises helper behaviour. Neither establishes plugin directory approval or end-to-end
performance in Claude Code or Codex.

| Check | Evidence and scope |
| --- | --- |
| **Plugin validation** | `claude plugin validate plugins/academic-poster` passes, and `plugins/academic-poster/plugin.json` validates against the Agent Plugins 1.0.0 schema (checked 2026-12-24 at 1.5.1, with `--profile directory --strict`; this does not include the directory's own safety scan). Codex has no documented validator; OpenAI's upload checks run when the package is submitted. Re-run against each release candidate. |
| **Automated regression** | [The suite](evals/run.mjs) runs on every pull request and every push to `main`, with the browser, Poppler and Chromium's sandbox required. See [this repository's workflow runs](https://github.com/dekunsun/academic-poster/actions/workflows/ci.yml) for the result, and the number of tests, at each commit. |
| **Mutation checks** | For the main controls (untraced numbers, the source-folder boundary, displayed-value matching, request blocking, the Content Security Policy), the maintainer removed the control and confirmed that the matching test then fails. |
| **Clean install** | A test copies only the plugin folder to an empty location, builds a poster there from material with no paper, and confirms that no output contains a path from the development machine. |
| **Worked example** | [examples/bioevidencebench](examples/bioevidencebench/) holds a poster with its sources, evidence records, PDF and reports. A test re-checks it on every run. |
| **Platform coverage** | End-to-end agent runs in Claude Code and Codex at this version, and full macOS and Windows test results, are not documented here. |

## Reproduce the checks

Run from a trusted clone of the repository. Record the commit, tool versions and test totals. The
[CI workflow](.github/workflows/ci.yml) runs on pushes to `main` and on pull requests.

```bash
git rev-parse HEAD
claude plugin validate plugins/academic-poster
```

The following setup downloads test dependencies. It is separate from plugin installation. Install Poppler and
the required system browser libraries first.

```bash
(cd evals && npm install && npx playwright install chromium)
node evals/run.mjs --require-browser --require-poppler --require-sandbox --verbose
```

The required flags prevent a missing browser, missing PDF tooling or a disabled Chromium sandbox from silently
reducing coverage. Run as a normal user: as root, Chromium's sandbox cannot start. See the
[test cases](evals/run.mjs) for the assertions and fixtures.

## Licensing, attribution and disclaimer

Copyright 2026 Dekun Sun.

| Material | Licence or terms |
| --- | --- |
| Plugin software (everything under [the plugin directory](plugins/academic-poster/)), tests and CI | [MIT](LICENSE) |
| Bundled third-party code | None. The plugin ships no npm packages and no fonts. |
| Tools the user installs: Node.js, Playwright, Chromium, Poppler | Each under its own licence. The plugin does not redistribute them. |
| Test fixture and worked example: text, charts and QR code | The maintainer's own BioEvidenceBench project, MIT |
| Scan detail in the fixture, the example and the README pictures | From the Biodiversity Heritage Library via the IMPACT ground-truth set, CC BY 3.0. Credited in the [fixture inventory](evals/fixtures/README.md). |
| Posters you make, and the papers, figures and logos you supply | Yours, or their owners'. The MIT licence does not cover them. |

The test assets, the example and the README images are outside the installable plugin.

You are responsible for making sure that the figures, logos and text on a poster may be used and published.
The [input guidance](plugins/academic-poster/skills/academic-poster/references/inputs.md) directs the agent to
use institutional logos only when the user supplies them. See [Terms of use](TERMS.md).

The software is provided as is, without warranty of any kind, as the MIT licence states. The checks described
on this page reduce errors. They do not certify a poster's scientific content, and the author remains
responsible for it.

Academic Poster is an independent project. It is not an Anthropic or OpenAI product, and Anthropic, OpenAI,
universities and conferences do not sponsor or endorse it.

## Maintenance and reporting

The [manifest](plugins/academic-poster/plugin.json) identifies the plugin version. The plugin has no
self-updater. The maintainer moved `v1.0.0` once during initial release preparation and intends to keep
published tags fixed. Use a commit SHA when reproducing an earlier review.

### Reporting a security concern

Until a dedicated private reporting channel is available, open a GitHub issue titled
`Private security contact requested`. The issue is public. Include only the affected version and a request for
a private channel. Wait for the maintainer to arrange private follow-up before sharing details.

Do not post proof-of-concept files, unpublished research, credentials, source excerpts or sensitive logs in a
public issue. For ordinary bugs, use a minimal synthetic example.
