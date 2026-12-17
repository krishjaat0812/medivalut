pragma circom 2.0.0;

// Threshold comparator circuit for MediVault ZK (self-contained, no external includes).
// Private input : value      (integer in [0, 2^32 - 1])
// Public inputs : threshold  (integer in [0, 2^32 - 1])
// Public output : isBelow    (1 if value < threshold, else 0)
//
// The proof shows only that the private value is below the public threshold.
// It does NOT prove who issued the value (see README limitations).

template Num2Bits(n) {
    signal input in;
    signal output out[n];
    var lc1 = 0;
    var e2 = 1;
    for (var i = 0; i < n; i++) {
        out[i] <-- (in >> i) & 1;
        out[i] * (out[i] - 1) === 0;
        lc1 += out[i] * e2;
        e2 = e2 + e2;
    }
    lc1 === in;
}

template LessThan(n) {
    assert(n <= 252);
    signal input in[2];
    signal output out;
    component n2b = Num2Bits(n + 1);
    n2b.in <== in[0] + (1 << n) - in[1];
    out <== 1 - n2b.out[n];
}

template ThresholdCheck() {
    signal input value;       // private witness
    signal input threshold;   // public
    signal output isBelow;    // public

    component lt = LessThan(32);
    lt.in[0] <== value;
    lt.in[1] <== threshold;

    isBelow <== lt.out;
}

component main {public [threshold]} = ThresholdCheck();
