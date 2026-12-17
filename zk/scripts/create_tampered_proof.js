const fs = require("node:fs");

function flipFinalDigit(value) {
    if (typeof value !== "string" || !/^[0-9]+$/.test(value)) {
        throw new TypeError("proof.pi_a[0] must be a decimal string.");
    }
    const replacement = value.endsWith("0") ? "1" : "0";
    return `${value.slice(0, -1)}${replacement}`;
}

function createTamperedProofFixtures(generated) {
    if (!generated || !generated.proof || !Array.isArray(generated.publicSignals)
        || !Array.isArray(generated.proof.pi_a) || generated.proof.pi_a.length < 1) {
        throw new TypeError("Expected a generated proof and publicSignals array.");
    }
    const tamperedProof = structuredClone(generated.proof);
    tamperedProof.pi_a[0] = flipFinalDigit(tamperedProof.pi_a[0]);

    const tamperedSignals = [...generated.publicSignals];
    if (tamperedSignals.length !== 1 || !/^(0|[1-9][0-9]*)$/.test(tamperedSignals[0])) {
        throw new TypeError("Expected exactly one decimal public signal.");
    }
    tamperedSignals[0] = (BigInt(tamperedSignals[0]) + 1n).toString();

    return {
        tamperedProof: { proof: tamperedProof, publicSignals: [...generated.publicSignals] },
        tamperedPublicSignals: { proof: structuredClone(generated.proof), publicSignals: tamperedSignals }
    };
}

if (require.main === module) {
    try {
        const input = JSON.parse(fs.readFileSync(0, "utf8"));
        process.stdout.write(JSON.stringify(createTamperedProofFixtures(input)));
    } catch {
        process.stderr.write(JSON.stringify({
            error: { code: "INVALID_FIXTURE", message: "Could not create tampered proof fixtures." }
        }));
        process.exitCode = 1;
    }
}

module.exports = { createTamperedProofFixtures };
