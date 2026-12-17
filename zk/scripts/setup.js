const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const build = path.join(root, "build");
const snarkjsCli = path.join(path.dirname(require.resolve("snarkjs")), "cli.cjs");

fs.mkdirSync(build, { recursive: true });

function run(args) {
    const result = spawnSync(process.execPath, [snarkjsCli, ...args], {
        cwd: root,
        stdio: "inherit",
        windowsHide: true
    });
    if (result.error) {
        throw new Error(`Could not run snarkjs: ${result.error.message}`);
    }
    if (result.status !== 0) {
        throw new Error(`snarkjs exited with status ${result.status}`);
    }
}

function entropy() {
    return crypto.randomBytes(32).toString("hex");
}

function main() {
    const r1cs = path.join(build, "threshold_check.r1cs");
    const ptau0 = path.join(build, "pot12_0000.ptau");
    const ptau1 = path.join(build, "pot12_0001.ptau");
    const ptauFinal = path.join(build, "pot12_final.ptau");
    const zkey0 = path.join(build, "threshold_check_0000.zkey");
    const zkeyFinal = path.join(build, "threshold_check_final.zkey");
    const verificationKey = path.join(build, "verification_key.json");
    for (const artifact of [ptau0, ptau1, ptauFinal, zkey0, zkeyFinal, verificationKey]) {
        fs.rmSync(artifact, { force: true });
    }

    if (!fs.existsSync(r1cs)) {
        throw new Error("Circuit is not compiled. Run `npm run compile` first.");
    }

    run(["powersoftau", "new", "bn128", "12", ptau0]);
    run([
        "powersoftau", "contribute", ptau0, ptau1,
        "--name=MediVault development contribution", `-e=${entropy()}`
    ]);
    run(["powersoftau", "prepare", "phase2", ptau1, ptauFinal]);
    run(["groth16", "setup", r1cs, ptauFinal, zkey0]);
    run([
        "zkey", "contribute", zkey0, zkeyFinal,
        "--name=MediVault development contribution", `-e=${entropy()}`
    ]);
    run(["zkey", "export", "verificationkey", zkeyFinal, verificationKey]);

    fs.rmSync(zkey0, { force: true });
    console.log("Development Groth16 setup complete.");
}

try {
    main();
} catch {
    console.error("Setup failed. Check the circuit build and snarkjs installation.");
    process.exitCode = 1;
}
