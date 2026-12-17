const { spawnSync } = require("node:child_process");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

async function generateProof(input) {
    const generation = spawnSync(
        process.execPath,
        [path.join(__dirname, "generate_proof.js")],
        {
            cwd: root,
            input: JSON.stringify(input),
            encoding: "utf8",
            windowsHide: true
        }
    );
    if (generation.error || generation.status !== 0) {
        throw new Error("Proof generation failed.");
    }
    const generated = JSON.parse(generation.stdout);
    const verification = spawnSync(
        process.execPath,
        [path.join(__dirname, "verify_proof.js")],
        {
            cwd: root,
            input: JSON.stringify({
                proof: generated.proof,
                public_inputs: generated.public_inputs
            }),
            encoding: "utf8",
            windowsHide: true
        }
    );
    if (verification.error || verification.status !== 0) {
        throw new Error("Proof verification failed.");
    }
    return JSON.parse(verification.stdout);
}

module.exports = { generateProof };
