# Blockers

| What | Effect | What would unblock it |
|---|---|---|
| Codex CLI is not installed or signed in here | No real Codex runs | Run `runners/run.mjs --platform codex` on a machine where it is; send back the results file |
| Antigravity CLI is not installed here | No real Antigravity runs | The Antigravity session runs the package and sends back its results file |
| The Codex and Antigravity adapters have never started a real client | Their checks for "plugin loaded" and "skill invoked" may be wrong | One smoke run each, reading the transcript by hand |
| No human raters | Quality claims rest on models | Two people, about 24 posters, the rubric in protocol section 10 |
| Chromium's sandbox cannot start in this container (root) | Renders here ran without it | CI runs the plugin's test suite with the sandbox; the manual workflow does the same for the benchmark |
