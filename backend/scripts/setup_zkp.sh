#!/usr/bin/env bash
# Compile the Circom circuit and run the local Groth16 trusted setup.
# Run from the backend/circuits directory: bash ../scripts/setup_zkp.sh
set -euo pipefail

CIRCUITS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/circuits"
cd "$CIRCUITS_DIR"

mkdir -p build

echo "[1/6] Installing circuit npm dependencies (if missing)"
if [ ! -d node_modules ]; then
  npm install --no-audit --no-fund
fi

echo "[2/6] Compiling threshold_check.circom"
npx circom2 threshold_check.circom --r1cs --wasm --sym -o build
cp build/threshold_check_js/threshold_check.wasm build/threshold_check.wasm

echo "[3/6] Generating local powers of tau (dev only, NOT for production)"
npx snarkjs powersoftau new bn128 12 build/pot_0000.ptau
npx snarkjs powersoftau contribute build/pot_0000.ptau build/pot_0001.ptau \
  --name="MediVault dev contribution" -e="medivault-dev-entropy-1"
npx snarkjs powersoftau prepare phase2 build/pot_0001.ptau build/pot_final.ptau

echo "[4/6] Groth16 circuit setup"
npx snarkjs groth16 setup build/threshold_check.r1cs build/pot_final.ptau build/threshold_check_0000.zkey

echo "[5/6] Contributing to phase 2 zkey"
npx snarkjs zkey contribute build/threshold_check_0000.zkey build/threshold_check_final.zkey \
  --name="MediVault dev phase2" -e="medivault-dev-entropy-2"

echo "[6/6] Exporting verification key"
npx snarkjs zkey export verificationkey build/threshold_check_final.zkey build/verification_key.json

echo "ZKP setup complete. Artifacts in $CIRCUITS_DIR/build"
