# Academic Poster

Editable, print-ready research posters from a paper, a draft, or just your results. Numerical findings are
traced to your source files, and missing or inconsistent evidence is flagged.

Ask your agent for a poster and say what you have: a paper PDF, a LaTeX or Overleaf folder, an abstract, or
a research workspace. The skill:
- asks for the board size and your colour;
- builds three drafts;
- renders the one you pick to an exact-size PDF;
- traces the numbers on it to their sources and reports what could not be checked.

## Install

In Claude Code:

```text
/plugin install academic-poster --marketplace dekunsun/academic-poster
```

## Try it

- "Make an A1 portrait poster from paper.pdf."
- "Build a 48x36in poster from this repository's README and results, without a paper."
- "Check poster.html: numbers against their sources, overflow and print size."

## What is inside

Instructions are in `skills/academic-poster/SKILL.md` and the scripts are in
`skills/academic-poster/scripts/`.

- **Requirements:** Node 18 or later; Playwright with Chromium for rendering, PDF export and layout checks;
  Poppler only for PDF inputs. No extra accounts or sign-ups. The plugin installs none of them. It looks for
  Playwright in your home folder, not in your project. Install it once with both commands:

  ```bash
  npm install --prefix ~/.academic-poster playwright
  npm exec --prefix ~/.academic-poster -- playwright install chromium
  ```

- **Privacy:** no developer-operated service and no telemetry. Rendering blocks web requests. Whatever you
  share in a session is still processed by your agent (Claude Code or Codex) and its model provider.

Source, documentation, examples and known limits: https://github.com/dekunsun/academic-poster

An independent, open-source project by Dekun Sun. MIT licence.
