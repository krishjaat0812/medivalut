pragma circom 2.0.0;

include "comparators.circom";
include "bitify.circom";

template ThresholdCheck() {
    signal input privateValue;
    signal input threshold;

    component privateValueBits = Num2Bits(32);
    privateValueBits.in <== privateValue;

    component thresholdBits = Num2Bits(32);
    thresholdBits.in <== threshold;

    component lessThan = LessThan(32);
    lessThan.in[0] <== privateValue;
    lessThan.in[1] <== threshold;
    lessThan.out === 1;
}

component main {public [threshold]} = ThresholdCheck();
