#!/usr/bin/env bash
# Thin wrapper — prefer the Python updater for reliable CloudFront JSON.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
exec python3 "$ROOT/scripts/configure-cloudfront-documents-origin.py" "$@"

