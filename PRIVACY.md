# Privacy policy

Academic Poster plugin (academic-poster), by ai4s.fyi. Effective 16 December 2026.

**The plugin collects no data.** It has no server, no account, no analytics and no tracking.

## What the plugin does with your files

The plugin is a set of instructions and scripts that run inside the coding agent you already use (Claude Code,
OpenAI Codex or Google Antigravity), on your computer or in the sandbox that agent provides.

- **What it reads:** the files you point the agent to. These can be a paper, its figures, a poster you made
  before, and logos.
- **What it writes:** the poster and its drafts (HTML), a PDF, preview images and a gallery page. It writes them
  into your project folder.
- **What the plugin sends:** nothing. The render and check scripts make no network requests. (What you share
  with the AI agent itself is covered below.)
  - Pages load no web fonts, scripts or images from the internet.
  - QR codes are made on your machine.
  - PDFs and previews come from a browser running on your machine (Playwright, Chrome, Chromium or Edge).
- **Saved settings:** only if you agree, the plugin keeps your poster settings in a file on your own computer
  (`~/.config/academic-poster/style.json`, or `%APPDATA%\academic-poster\style.json` on Windows). These can be your
  colour, board size, an earlier poster's location, logo files and, only if you agree separately, your name and
  affiliation. The file is never uploaded. `prefs.mjs forget` deletes it.

## The AI service you use

The plugin runs inside an AI agent. Whatever you share with that agent, such as your paper and your requests,
is handled by that agent's provider under its own privacy policy:

- Anthropic for Claude
- OpenAI for Codex
- Google for Antigravity

The plugin adds no other recipient.

## Changes and contact

Changes to this policy will be posted on this page with a new date. For questions, open an issue at
https://github.com/dekunsun/academic-poster or use the contact details at https://ai4s.fyi/about.
