#!/usr/bin/env node
/*
 * Generate a Groth16 proof for the threshold check circuit.
 *
 * The private value is read from STDIN as JSON and is never written to disk
 * or printed to stdout/stderr:
 *   echo '{"value": 42, "threshold": 100, "out_dir": "..."}' | node generate_proof.js
 *
 * Output: prints JSON { proofFile, publicFile, publicSignals } to stdout.
 * The proof/public files are written to out_dir (default: circuits/build/proofs).
 */
const fs = require("fs");
const path = require("path");
const snarkjs = require(path.join(__dirname, "..", "circuits", "node_modules", "snarkjs"));

const BUILD_DIR = path.join(__dirname, "..", "circuits", "build");
const WASM = path.join(BUILD_DIR, "threshold_check.wasm");
const ZKEY = path.join(BUILD_DIR, "threshold_check_final.zkey");

function fail(msg) {
  console.error(JSON.stringify({ error: msg }));
  process.exit(1);
}

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => (raw += chunk));
process.stdin.on("end", async () => {
  try {
    if (!fs.existsSync(WASM) || !fs.existsSync(ZKEY)) {
      fail("Circuit artifacts are missing. Run scripts/setup_zkp.sh first.");
    }
    const input = JSON.parse(raw);
    if (!Number.isInteger(input.value) || !Number.isInteger(input.threshold)) {
      fail("value and threshold must be integers");
    }
    if (input.value < 0 || input.value > 0xffffffff || input.threshold < 0 || input.threshold > 0xffffffff) {
      fail("value and threshold must fit in 32 unsigned bits");
    }
    const outDir = input.out_dir || path.join(BUILD_DIR, "proofs");
    fs.mkdirSync(outDir, { recursive: true });

    const { proof, publicSignals } = await snarkjs.groth16.fullProve(
      { value: input.value, threshold: input.threshold },
      WASM,
      ZKEY
    );

    const proofFile = path.join(outDir, "proof.json");
    const publicFile = path.join(outDir, "public.json");
    fs.writeFileSync(proofFile, JSON.stringify(proof, null, 2));
    fs.writeFileSync(publicFile, JSON.stringify(publicSignals, null, 2));

    process.stdout.write(JSON.stringify({ proofFile, publicFile, publicSignals }));
    process.exit(0);
  } catch (err) {
    fail(err && err.message ? err.message : String(err));
  }
});
