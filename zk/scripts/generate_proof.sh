#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
node src/generate_proof.js
