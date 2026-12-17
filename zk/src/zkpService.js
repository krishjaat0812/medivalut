const fs = require("node:fs");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const snarkjs = require("snarkjs");

const BUILD = path.resolve(__dirname, "..", "build");
const UINT32_MAX = 0xffffffff;

class ZKPError extends Error {
    constructor(code, message) {
        super(message);
        this.name = "ZKPError";
        this.code = code;
    }
}

function parseUint32(value, field) {
    if (!Number.isSafeInteger(value) || value < 0 || value > UINT32_MAX) {
        throw new ZKPError("INVALID_INPUT", `${field} must be an integer in [0, 4294967295].`);
    }
    return String(value);
}

function ensureArtifacts(paths) {
    for (const [file, label] of paths) {
        if (!fs.existsSync(file)) {
            throw new ZKPError("SETUP_REQUIRED", `${label} is missing; restore the documented demo artifacts.`);
        }
    }
}

function isConstraintFailure(error) {
    return typeof error?.message === "string"
        && /Assert Failed|Error in template ThresholdCheck_/i.test(error.message);
}

async function generateProof(inputs) {
    if (inputs === null || typeof inputs !== "object" || Array.isArray(inputs)) {
        throw new ZKPError("INVALID_INPUT", "inputs must be an object.");
    }
    if (!Object.prototype.hasOwnProperty.call(inputs, "privateValue")
        || !Object.prototype.hasOwnProperty.call(inputs, "threshold")) {
        throw new ZKPError("INVALID_INPUT", "privateValue and threshold are required.");
    }

    const privateValue = parseUint32(inputs.privateValue, "privateValue");
    const threshold = parseUint32(inputs.threshold, "threshold");
    const wasm = path.join(BUILD, "threshold_check_js", "threshold_check.wasm");
    const zkey = path.join(BUILD, "threshold_check_final.zkey");
    ensureArtifacts([[wasm, "Circuit WASM"], [zkey, "Groth16 proving key"]]);

    const started = performance.now();
    let result;
    try {
        result = await snarkjs.groth16.fullProve(
            { privateValue, threshold },
            wasm,
            zkey
        );
    } catch (error) {
        if (isConstraintFailure(error)) {
            throw new ZKPError("INELIGIBLE_PATIENT", "The private value does not satisfy the threshold claim.");
        }
        throw new ZKPError("PROOF_GENERATION_FAILED", "Groth16 proof generation failed.");
    }

    if (!Array.isArray(result.publicSignals)
        || result.publicSignals.length !== 1
        || result.publicSignals[0] !== threshold) {
        throw new ZKPError("INTERNAL_ERROR", "Proof has an unexpected public signal.");
    }

    return {
        proof: result.proof,
        publicSignals: result.publicSignals,
        proofTimeMs: Number((performance.now() - started).toFixed(2))
    };
}

function validateProof(proof) {
    if (proof === null || typeof proof !== "object" || Array.isArray(proof)) {
        throw new ZKPError("INVALID_PROOF", "proof must be an object.");
    }
    if (proof.protocol !== "groth16" || proof.curve !== "bn128") {
        throw new ZKPError("INVALID_PROOF", "proof must use the expected Groth16 BN254 format.");
    }
    const validCoordinate = (value) => typeof value === "string" && /^(0|[1-9][0-9]*)$/.test(value);
    if (!Array.isArray(proof.pi_a) || proof.pi_a.length !== 3 || !proof.pi_a.every(validCoordinate)
        || !Array.isArray(proof.pi_b) || proof.pi_b.length !== 3
        || !proof.pi_b.every((point) => Array.isArray(point) && point.length === 2 && point.every(validCoordinate))
        || !Array.isArray(proof.pi_c) || proof.pi_c.length !== 3 || !proof.pi_c.every(validCoordinate)) {
        throw new ZKPError("INVALID_PROOF", "proof coordinates have an invalid shape.");
    }
}

function validatePublicSignals(publicSignals) {
    if (!Array.isArray(publicSignals) || publicSignals.length !== 1
        || typeof publicSignals[0] !== "string"
        || !/^(0|[1-9][0-9]*)$/.test(publicSignals[0])) {
        throw new ZKPError("INVALID_PUBLIC_SIGNALS", "publicSignals must contain one decimal threshold string.");
    }
    const threshold = BigInt(publicSignals[0]);
    if (threshold > BigInt(UINT32_MAX)) {
        throw new ZKPError("INVALID_PUBLIC_SIGNALS", "threshold must be in [0, 4294967295].");
    }
}

async function verifyProof(proof, publicSignals) {
    validateProof(proof);
    validatePublicSignals(publicSignals);

    const verificationKey = path.join(BUILD, "verification_key.json");
    ensureArtifacts([[verificationKey, "Groth16 verification key"]]);
    let key;
    try {
        key = JSON.parse(fs.readFileSync(verificationKey, "utf8"));
    } catch {
        throw new ZKPError("SETUP_REQUIRED", "Groth16 verification key is invalid.");
    }

    const started = performance.now();
    let verified;
    try {
        verified = await snarkjs.groth16.verify(key, publicSignals, proof);
    } catch {
        throw new ZKPError("INVALID_PROOF", "Proof is malformed or cannot be verified.");
    }
    return {
        verified,
        verifyTimeMs: Number((performance.now() - started).toFixed(2))
    };
}

function readStdin() {
    try {
        return JSON.parse(fs.readFileSync(0, "utf8"));
    } catch {
        throw new ZKPError("INVALID_INPUT", "Input must be valid JSON.");
    }
}

async function runCli() {
    const operation = process.argv[2];
    const input = readStdin();
    if (operation === "generate") {
        return generateProof(input);
    }
    if (operation === "verify") {
        return verifyProof(input.proof, input.publicSignals);
    }
    throw new ZKPError("INVALID_OPERATION", "Operation must be generate or verify.");
}

if (require.main === module) {
    runCli().then((result) => {
        process.stdout.write(JSON.stringify(result), () => process.exit(0));
    }).catch((error) => {
        const safeError = error instanceof ZKPError
            ? { code: error.code, message: error.message }
            : { code: "ZKP_ERROR", message: "ZKP operation failed." };
        process.stderr.write(JSON.stringify({ error: safeError }), () => process.exit(1));
    });
}

module.exports = { ZKPError, generateProof, verifyProof };
