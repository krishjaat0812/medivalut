#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")/.."
node src/verify_proof.js
