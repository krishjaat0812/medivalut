const fs = require("node:fs");
const path = require("node:path");
const snarkjs = require("snarkjs");

const root = path.resolve(__dirname, "..");
const build = path.join(root, "build");
const UINT32_MAX = (2 ** 32) - 1;

function fail(code, message) {
    const error = new Error(message);
    error.code = code;
    error.safe = true;
    throw error;
}

function parseUnsignedInteger(value, name) {
    if (!Number.isSafeInteger(value) || value < 0 || value > UINT32_MAX) {
        fail("INVALID_INPUT", `${name} must be an integer in [0, 4294967295].`);
    }
    return String(value);
}

function readInput() {
    let raw = "";
    try {
        raw = fs.readFileSync(0, "utf8");
    } catch {
        fail("INVALID_INPUT", "Expected a JSON input object on stdin.");
    }

    let input;
    try {
        input = JSON.parse(raw);
    } catch {
        fail("INVALID_INPUT", "Input must be valid JSON.");
    }
    if (input === null || typeof input !== "object" || Array.isArray(input)) {
        fail("INVALID_INPUT", "Input must be a JSON object.");
    }
    if (!Object.prototype.hasOwnProperty.call(input, "private_value")) {
        fail("INVALID_INPUT", "Missing required field: private_value.");
    }
    if (!Object.prototype.hasOwnProperty.call(input, "threshold")) {
        fail("INVALID_INPUT", "Missing required field: threshold.");
    }
    return input;
}

async function main() {
    const input = readInput();
    const privateValue = parseUnsignedInteger(input.private_value, "private_value");
    const threshold = parseUnsignedInteger(input.threshold, "threshold");
    const wasm = path.join(build, "threshold_check_js", "threshold_check.wasm");
    const zkey = path.join(build, "threshold_check_final.zkey");

    if (!fs.existsSync(wasm) || !fs.existsSync(zkey)) {
        fail("SETUP_REQUIRED", "Proof artifacts are missing. Run `npm run setup` first.");
    }

    const { proof, publicSignals } = await snarkjs.groth16.fullProve(
        { privateValue, threshold },
        wasm,
        zkey
    );

    if (publicSignals.length !== 1 || publicSignals[0] !== threshold) {
        fail("INTERNAL_ERROR", "Generated proof has an unexpected public input.");
    }

    process.stdout.write(JSON.stringify({
        success: true,
        proof,
        public_inputs: publicSignals,
        claim_type: "value_below_threshold"
    }), () => process.exit(0));
}

main().catch((error) => {
    process.stderr.write(JSON.stringify({
        error: {
            code: error.safe ? error.code : "PROOF_GENERATION_FAILED",
            message: error.safe ? error.message : "Proof generation failed."
        }
    }), () => process.exit(1));
});
