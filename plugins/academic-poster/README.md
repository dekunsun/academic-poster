# Academic Poster

Editable, print-ready research posters from a paper, a draft, or just your results. Numerical findings are
traced to your source files, and missing or inconsistent evidence is flagged.

Ask your agent for a poster and say what you have: a paper PDF, a LaTeX or Overleaf folder, an abstract, or
a research workspace. The skill:
- asks for the board size and your colour;
- builds three drafts;
- renders the one you pick to an exact-size PDF;
- traces the numbers on it to their sources and reports what could not be checked.

Instructions are in `skills/academic-poster/SKILL.md` and the scripts are in
`skills/academic-poster/scripts/`.

- **Requirements:** Node 18 or later; Playwright with Chromium for rendering, PDF export and layout checks;
  Poppler only for PDF inputs. No extra accounts or API keys.
- **Privacy:** no developer-operated service and no telemetry. Rendering blocks web requests. Whatever you
  share in a session is still processed by your agent (Claude Code or Codex) and its model provider.

Source, documentation and examples: https://github.com/dekunsun/academic-poster

An independent, open-source project by Dekun Sun. MIT licence.
