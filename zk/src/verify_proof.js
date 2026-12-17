const fs = require("node:fs");
const path = require("node:path");
const snarkjs = require("snarkjs");

const verificationKeyPath = path.resolve(__dirname, "..", "build", "verification_key.json");
const UINT32_MAX = (2 ** 32) - 1;

function fail(code, message) {
    const error = new Error(message);
    error.code = code;
    error.safe = true;
    throw error;
}

function validatePublicInputs(publicInputs) {
    if (!Array.isArray(publicInputs) || publicInputs.length !== 1) {
        fail("INVALID_PUBLIC_INPUTS", "public_inputs must contain exactly one threshold.");
    }
    const threshold = publicInputs[0];
    if (typeof threshold !== "string" || !/^(0|[1-9][0-9]*)$/.test(threshold)) {
        fail("INVALID_PUBLIC_INPUTS", "The public threshold must be a decimal integer string.");
    }
    const value = Number(threshold);
    if (!Number.isSafeInteger(value) || value < 0 || value > UINT32_MAX) {
        fail("INVALID_PUBLIC_INPUTS", "The public threshold must be in [0, 4294967295].");
    }
}

async function main() {
    let input;
    try {
        input = JSON.parse(fs.readFileSync(0, "utf8"));
    } catch {
        fail("INVALID_INPUT", "Input must be valid JSON.");
    }
    if (input === null || typeof input !== "object" || Array.isArray(input)) {
        fail("INVALID_INPUT", "Input must be a JSON object.");
    }
    if (input.proof === null || typeof input.proof !== "object" || Array.isArray(input.proof)) {
        fail("INVALID_PROOF", "proof must be a proof object.");
    }
    validatePublicInputs(input.public_inputs);
    if (!fs.existsSync(verificationKeyPath)) {
        fail("SETUP_REQUIRED", "Verification key is missing. Run `npm run setup` first.");
    }

    const verificationKey = JSON.parse(fs.readFileSync(verificationKeyPath, "utf8"));
    let verified;
    try {
        verified = await snarkjs.groth16.verify(verificationKey, input.public_inputs, input.proof);
    } catch {
        fail("INVALID_PROOF", "Proof is malformed or cannot be verified.");
    }
    process.stdout.write(JSON.stringify({ verified }), () => process.exit(0));
}

main().catch((error) => {
    process.stderr.write(JSON.stringify({
        error: {
            code: error.safe ? error.code : "VERIFICATION_FAILED",
            message: error.safe ? error.message : "Proof verification failed."
        }
    }), () => process.exit(1));
});
