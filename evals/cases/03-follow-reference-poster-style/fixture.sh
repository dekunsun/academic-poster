#!/usr/bin/env bash
set -euo pipefail
CASE_DIR="$(cd "$(dirname "$0")" && pwd)"
cp -R "$CASE_DIR/../../fixtures/mini-paper/." .
mkdir -p references
cp "$CASE_DIR/../../fixtures/old-poster/old-poster.html" references/old-poster.html
[ -f references/old-poster.html ] || { echo "missing old-poster.html fixture" >&2; exit 1; }
