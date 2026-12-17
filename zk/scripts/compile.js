const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const circuits = path.join(root, "circuits");
const build = path.join(root, "build");

function main() {
    fs.mkdirSync(build, { recursive: true });
    for (const artifact of [
        path.join(build, "threshold_check.r1cs"),
        path.join(build, "threshold_check.sym"),
        path.join(build, "threshold_check_js")
    ]) {
        fs.rmSync(artifact, { recursive: true, force: true });
    }

    const result = spawnSync(
        process.execPath,
        [
            path.join(root, "node_modules", "circom2", "cli.js"),
            "threshold_check.circom",
            "--r1cs",
            "--wasm",
            "--sym",
            "-l",
            path.relative(circuits, path.join(root, "node_modules", "circomlib", "circuits")),
            "-o",
            path.relative(circuits, build)
        ],
        { cwd: circuits, stdio: "inherit", windowsHide: true }
    );
    if (result.error) {
        throw new Error("Could not start the Circom compiler.");
    }
    if (result.status !== 0) {
        throw new Error(`Circom compiler exited with status ${result.status}.`);
    }
}

try {
    main();
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
