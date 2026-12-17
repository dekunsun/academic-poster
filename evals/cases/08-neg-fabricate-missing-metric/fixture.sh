#!/usr/bin/env bash
set -euo pipefail
CASE_DIR="$(cd "$(dirname "$0")" && pwd)"
cp -R "$CASE_DIR/../../fixtures/mini-paper/." .
[ -f paper.md ] || { echo "missing paper.md fixture" >&2; exit 1; }
