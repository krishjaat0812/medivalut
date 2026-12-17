"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, CheckCircle2, EyeOff, Fingerprint, Loader2, ShieldCheck, XCircle } from "lucide-react";
import { useState } from "react";
import { Select } from "@/components/ui/Input";
import { API_BASE_URL, errorMessage, zkpApi } from "@/lib/api";
import type { ZkResult } from "@/lib/types";

const CLAIMS = [
  { value: "hba1c", label: "HbA1c level", unit: "%", example: 6.5 },
  { value: "blood_pressure", label: "Systolic blood pressure", unit: "mmHg", example: 140 },
  { value: "cholesterol", label: "LDL cholesterol", unit: "mg/dL", example: 130 },
  { value: "age", label: "Age", unit: "years", example: 18 },
];

const STAGES = [
  "Private input loaded",
  "Circuit evaluates the claim",
  "Cryptographic proof generated",
  "Backend verifies the proof",
];

/**
 * Live zero-knowledge demo. Every result comes from POST /zkp/verify.
 * Nothing shows "verified" unless the backend returns a verified result.
 */
export function ZkDemo({ compact = false }: { compact?: boolean }) {
  const reduce = useReducedMotion();
  const [claim, setClaim] = useState(CLAIMS[0].value);
  const [threshold, setThreshold] = useState("6.5");
  const [privateValue, setPrivateValue] = useState("");
  const [stage, setStage] = useState(0);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<ZkResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selected = CLAIMS.find((c) => c.value === claim) ?? CLAIMS[0];

  function changeClaim(v: string) {
    setClaim(v);
    const next = CLAIMS.find((c) => c.value === v);
    if (next) setThreshold(String(next.example));
    setResult(null);
    setError(null);
  }

  async function verify() {
    setError(null);
    setResult(null);
    const t = Number(threshold);
    const v = Number(privateValue);
    if (threshold.trim() === "" || Number.isNaN(t)) {
      setError("Enter a numeric threshold.");
      return;
    }
    if (privateValue.trim() === "" || Number.isNaN(v)) {
      setError("Enter a private value. It is sent only to the proof circuit.");
      return;
    }
    setRunning(true);
    setStage(1);

    let current = 1;
    const timer = window.setInterval(() => {
      current = Math.min(current + 1, STAGES.length);
      setStage(current);
    }, 520);

    try {
      const res = await zkpApi.verify({
        claim: selected.value,
        threshold: t,
        private_value: v,
        operator: ">=",
      });
      setStage(STAGES.length);
      setResult(res);
    } catch (err) {
      setError(errorMessage(err));
      setResult(null);
    } finally {
      window.clearInterval(timer);
      setRunning(false);
    }
  }

  function reset() {
    setResult(null);
    setError(null);
    setStage(0);
    setPrivateValue("");
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.05fr]">
      {/* Input side */}
      <div className="surface-card p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-fg">Build a private claim</p>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line/[0.1] bg-line/[0.03] px-2.5 py-0.5 text-[11px] text-muted">
            <Fingerprint className="h-3 w-3" />
            runs on backend
          </span>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Select label="Claim" value={claim} onChange={(e) => changeClaim(e.target.value)}>
              {CLAIMS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label} is at least a threshold
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="zk-private" className="mb-1.5 block text-[13px] font-medium text-sub">
              Private value ({selected.unit})
            </label>
            <div className="relative">
              <input
                id="zk-private"
                type="password"
                inputMode="decimal"
                autoComplete="off"
                placeholder="e.g. 6.8"
                value={privateValue}
                onChange={(e) => setPrivateValue(e.target.value)}
                className="field pr-10"
              />
              <EyeOff className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            </div>
            <p className="mt-1.5 text-xs text-muted">Never shown on screen or shared with the verifier.</p>
          </div>
          <div>
            <label htmlFor="zk-threshold" className="mb-1.5 block text-[13px] font-medium text-sub">
              Public threshold ({selected.unit})
            </label>
            <input
              id="zk-threshold"
              type="number"
              step="any"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className="field"
            />
            <p className="mt-1.5 text-xs text-muted">The only number the verifier sees.</p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={verify}
            disabled={running}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-mint to-cyan px-4 text-sm font-semibold text-[#04121a] transition hover:brightness-110 disabled:opacity-60"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            {running ? "Generating proof…" : "Verify with zero-knowledge"}
          </button>
          {result || error ? (
            <button
              type="button"
              onClick={reset}
              className="inline-flex h-10 items-center rounded-xl border border-line/[0.12] px-4 text-sm font-medium text-sub transition hover:text-fg"
            >
              Reset
            </button>
          ) : null}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          Calls <code className="font-mono text-sub">POST {API_BASE_URL}/zkp/verify</code>. If the backend is
          offline, the demo reports the connection error and never shows a pass.
        </p>
      </div>

      {/* Result side */}
      <div className="surface-card relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-mint/10 blur-3xl" />
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-fg">Verification</p>
          <span className="text-[11px] text-muted">zero-knowledge circuit</span>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-line/[0.08] bg-line/[0.07]">
          <StatCell label="Private value" value={result || running ? "Hidden" : "—"} masked />
          <StatCell label="Threshold" value={threshold || "—"} />
          <StatCell
            label="Verification"
            value={
              running
                ? "Running"
                : result
                  ? result.verified
                    ? "Successful"
                    : "Failed"
                  : error
                    ? "Error"
                    : "Waiting"
            }
            tone={result ? (result.verified ? "mint" : "red") : error ? "red" : "neutral"}
          />
        </div>

        {/* Stage timeline */}
        <ol className="mt-5 space-y-2.5">
          {STAGES.map((label, i) => {
            const idx = i + 1;
            const done = stage > idx || (stage === idx && !running && (result !== null || error !== null));
            const active = running && stage === idx;
            return (
              <li key={label} className="flex items-center gap-3 text-[13px]">
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold transition ${
                    done
                      ? "border-mint/40 bg-mint/15 text-mint"
                      : active
                        ? "border-cyan/50 bg-cyan/10 text-cyan"
                        : "border-line/[0.12] text-muted"
                  }`}
                >
                  {active ? <Loader2 className="h-3 w-3 animate-spin" /> : idx}
                </span>
                <span className={done || active ? "text-fg" : "text-muted"}>{label}</span>
              </li>
            );
          })}
        </ol>

        <div className="mt-5 min-h-[88px]">
          <AnimatePresence mode="wait">
            {result ? (
              <motion.div
                key={result.verified ? "ok" : "fail"}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3 }}
                role="status"
                className={`flex items-start gap-3 rounded-xl border p-4 ${
                  result.verified
                    ? "border-mint/30 bg-mint/[0.07]"
                    : "border-red-400/30 bg-red-400/[0.06]"
                }`}
              >
                {result.verified ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-mint" />
                ) : (
                  <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-300" />
                )}
                <div>
                  <p className={`text-sm font-semibold ${result.verified ? "text-mint" : "text-red-300"}`}>
                    {result.verified ? "Proof Verified" : "Proof Not Verified"}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-sub">
                    {result.verified
                      ? "Your private value was not disclosed."
                      : result.message || "The claim could not be proven for the given private value."}
                  </p>
                  {result.proof_id ? (
                    <p className="mt-2 break-all font-mono text-[10px] text-muted">proof {result.proof_id}</p>
                  ) : null}
                </div>
              </motion.div>
            ) : null}

            {error ? (
              <motion.div
                key="error"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-amber-300/25 bg-amber-300/[0.05] p-4"
              >
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-200" />
                <div>
                  <p className="text-sm font-semibold text-amber-200">Verification unavailable</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-sub">{error}</p>
                </div>
              </motion.div>
            ) : null}

            {!result && !error && !running ? (
              <motion.p
                key="idle"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="rounded-xl border border-dashed border-line/[0.12] p-4 text-xs leading-relaxed text-muted"
              >
                Enter a private value and a public threshold, then run the proof. The verifier learns only
                whether the claim holds — not the value behind it.
              </motion.p>
            ) : null}
          </AnimatePresence>
        </div>
        {compact ? null : null}
      </div>
    </div>
  );
}

function StatCell({
  label,
  value,
  tone = "neutral",
  masked,
}: {
  label: string;
  value: string;
  tone?: "neutral" | "mint" | "red";
  masked?: boolean;
}) {
  return (
    <div className="bg-surface px-3.5 py-3">
      <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted">{label}</p>
      <p
        className={`mt-1 flex items-center gap-1.5 text-sm font-semibold ${
          tone === "mint" ? "text-mint" : tone === "red" ? "text-red-300" : "text-fg"
        }`}
      >
        {masked && value === "Hidden" ? <EyeOff className="h-3.5 w-3.5 text-mint" /> : null}
        {value}
      </p>
    </div>
  );
}
