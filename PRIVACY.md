# Privacy

Academic Poster is a plugin for Claude Code and OpenAI Codex made of instructions and local scripts. It has no
server and no account.

## What the plugin does with your files

- **The scripts run on your computer.** They read the files you point them at (a paper, a draft, a results
  folder, a poster) and write the poster and its reports next to them.
- **The scripts make no network requests of their own.** The browser they drive for rendering is set to
  refuse every web request, so a poster cannot load fonts, scripts or images from the internet while it is
  checked. Once you open a poster in your own browser, that browser's settings apply.
- **The plugin collects no data.** No analytics, no telemetry, no usage logs.
- **Saved settings stay on your computer.** If you ask it to remember your colour, board size, logo or
  reference poster, they are saved in one file:
  - `~/.config/academic-poster/style.json` (macOS and Linux);
  - `AppData\Roaming\academic-poster\style.json` in your home folder (Windows).

  Delete that file to remove them.

## What the agent does with your material

The plugin runs inside your agent, Claude Code or Codex. Whatever you share with the agent, or the agent reads
to build the poster, is processed by that agent and its model provider (Anthropic or OpenAI) under their terms,
as in any other session. The plugin does not change that.

Posters often contain unpublished work. Share only what you are allowed to share with your agent and model
provider.

## Contact

Open an issue at https://github.com/dekunsun/academic-poster/issues.
