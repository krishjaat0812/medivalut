#!/usr/bin/env node
/*
 * Verify a Groth16 proof with the exported verification key.
 *
 * Reads JSON from STDIN: { "proof": {...}, "publicSignals": ["1","100"] }
 * Prints JSON to stdout: { "valid": true|false }
 * Invalid proofs are never treated as errors; only crashes exit non-zero.
 */
const fs = require("fs");
const path = require("path");
const snarkjs = require(path.join(__dirname, "..", "circuits", "node_modules", "snarkjs"));

const BUILD_DIR = path.join(__dirname, "..", "circuits", "build");
const VKEY = path.join(BUILD_DIR, "verification_key.json");

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", async () => {
  try {
    if (!fs.existsSync(VKEY)) {
      process.stdout.write(JSON.stringify({ valid: false, error: "verification key missing" }));
      process.exit(0);
    }
    const input = JSON.parse(raw);
    const vkey = JSON.parse(fs.readFileSync(VKEY, "utf8"));
    let valid = false;
    try {
      valid = await snarkjs.groth16.verify(vkey, input.publicSignals, input.proof);
    } catch (e) {
      valid = false;
    }
    process.stdout.write(JSON.stringify({ valid: valid === true }));
    process.exit(0);
  } catch (err) {
    process.stdout.write(JSON.stringify({ valid: false, error: err && err.message ? err.message : String(err) }));
    process.exit(0);
  }
});
