const { generateProof } = require("../src/demo_api");

async function main() {
    const result = await generateProof({ private_value: 58, threshold: 65 });
    process.stdout.write("Generated proof for a private synthetic value (58 tenths) below 65 tenths.\n");
    process.stdout.write(`Server verification: ${result.verified ? "PASS" : "FAIL"}\n`);
    process.stdout.write("The verifier received the proof and public threshold only.\n");
}

main().catch(() => {
    console.error("Demo failed. Run `npm run setup` and `npm test` for diagnostics.");
    process.exitCode = 1;
});
