#!/usr/bin/env bash
set -euo pipefail
CASE_DIR="$(cd "$(dirname "$0")" && pwd)"
TEMPLATE="$CASE_DIR/../../../plugins/academic-poster/skills/make-poster/assets/template.html"
cp -R "$CASE_DIR/../../fixtures/mini-paper/." .
cp "$TEMPLATE" poster.html
node -e '
  const fs = require("fs");
  let s = fs.readFileSync("poster.html", "utf8");
  const target = "<span class=\"v\" data-src=\"Table 2\">0.60 → 0.95</span>";
  if (!s.includes(target)) process.exit(1);
  s = s.replace(
    target,
    "<span class=\"v\" data-src=\"Table 1\" data-nums=\"0.91\">0.97</span>"
  );
  s = s.replace("What the number measures", "SpecCheck Value F1 (hand-edited)");
  fs.writeFileSync("poster.html", s);
'
grep -q 'data-nums="0.91"' poster.html || { echo "failed to seed edited poster.html" >&2; exit 1; }
