"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileWarning,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Primitives";
import { JsonInspector } from "@/components/ui/JsonInspector";
import { API_BASE_URL, errorMessage, groth16Api } from "@/lib/api";
import { emitDemoEvent, getLatestProof, useDemoEvents } from "@/lib/demoBus";
import type { Groth16Proof, ProofPayload, ProofVerifyResult } from "@/lib/types";

function mutateCoordinate(value: unknown): unknown {
  if (typeof value === "string") {
    if (/^-?\d+$/.test(value)) {
      const zero = BigInt(0);
      const one = BigInt(1);
      const n = BigInt(value);
      return (n === zero ? one : n - one).toString();
    }
    return `${value}1`;
  }
  if (typeof value === "number") return value === 0 ? 1 : value - 1;
  if (Array.isArray(value)) {
    const copy = [...value];
    if (copy.length) copy[0] = mutateCoordinate(copy[0]);
    return copy;
  }
  if (value && typeof value === "object") {
    const copy = { ...(value as Record<string, unknown>) };
    const key = Object.keys(copy)[0];
    if (key) copy[key] = mutateCoordinate(copy[key]);
    return copy;
  }
  return value;
}

function mutateProof(proof: Groth16Proof): Groth16Proof {
  const copy = JSON.parse(JSON.stringify(proof)) as Groth16Proof;
  copy.pi_a = mutateCoordinate(copy.pi_a);
  return copy;
}

function firstCoordinate(value: unknown): string {
  if (Array.isArray(value) && value.length) return String(value[0]);
  if (value && typeof value === "object") {
    const first = Object.values(value as Record<string, unknown>)[0];
    return String(first);
  }
  return String(value);
}

function Outcome({ label, result, tampered }: { label: string; result: ProofVerifyResult; tampered?: boolean }) {
  const rejected = !result.verified;
  const tone = rejected
    ? "border-red-400/30 bg-red-400/[0.06]"
    : tampered
      ? "border-amber-300/30 bg-amber-300/[0.05]"
      : "border-mint/30 bg-mint/[0.06]";
  const title = rejected
    ? `${label}: rejected by backend`
    : tampered
      ? `${label}: backend accepted the modified proof`
      : `${label}: verified by backend`;
  return (
    <div role="status" className={`rounded-xl border p-3.5 ${tone}`}>
      <div className="flex flex-wrap items-center gap-2">
        {rejected ? (
          <XCircle className="h-4 w-4 shrink-0 text-red-300" />
        ) : tampered ? (
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-200" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-mint" />
        )}
        <p className={`text-xs font-semibold ${rejected ? "text-red-300" : tampered ? "text-amber-200" : "text-mint"}`}>
          {title}
        </p>
        <Badge tone={rejected ? "red" : tampered ? "amber" : "mint"}>HTTP {result.httpStatus || "—"}</Badge>
        <span className="text-[11px] text-muted">
          verifyTimeMs: {typeof result.verifyTimeMs === "number" ? `${result.verifyTimeMs} ms` : "not returned"}
        </span>
      </div>
      <p className="mt-1.5 text-[11.5px] leading-relaxed text-sub">
        verified: <span className="font-mono text-fg">{String(result.verified)}</span>. This is the actual response
        from <code className="font-mono">POST {API_BASE_URL}/zkp/verify-proof</code>.
      </p>
      <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-line/[0.07] bg-ink/40 p-2.5 font-mono text-[10.5px] leading-relaxed text-sub">
        {result.error
          ? result.error
          : result.body === undefined || result.body === ""
            ? "Empty response body"
            : typeof result.body === "string"
              ? result.body
              : JSON.stringify(result.body, null, 2)}
      </pre>
    </div>
  );
}

/**
 * Doctor-side verification panel. Works only with the public proof payload
 * sent by the patient side. Never receives private values.
 */
export function ProofVerifier() {
  const [payload, setPayload] = useState<ProofPayload | null>(null);
  const [genuine, setGenuine] = useState<ProofVerifyResult | null>(null);
  const [genuineBusy, setGenuineBusy] = useState(false);
  const [tampered, setTampered] = useState<{ proof: Groth16Proof; result: ProofVerifyResult } | null>(null);
  const [tamperBusy, setTamperBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadLatest = useCallback(() => {
    setPayload(getLatestProof());
    setGenuine(null);
    setTampered(null);
    setError(null);
  }, []);

  useEffect(() => {
    loadLatest();
  }, [loadLatest]);

  useDemoEvents(
    useCallback(
      (ev) => {
        if (ev.type === "proof-sent") loadLatest();
      },
      [loadLatest]
    )
  );

  async function verifyGenuine() {
    if (!payload) return;
    setGenuineBusy(true);
    setError(null);
    setGenuine(null);
    try {
      const res = await groth16Api.verifyProof(payload);
      setGenuine(res);
      emitDemoEvent(res.verified ? "proof-verified" : "proof-rejected", {
        claim: payload.claim,
        threshold: payload.threshold,
        httpStatus: res.httpStatus,
        verifyTimeMs: res.verifyTimeMs ?? null,
        tampered: false,
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setGenuineBusy(false);
    }
  }

  async function tamperAndVerify() {
    if (!payload) return;
    setTamperBusy(true);
    setError(null);
    setTampered(null);
    const modified = mutateProof(payload.proof);
    try {
      const res = await groth16Api.verifyProof({ ...payload, proof: modified });
      setTampered({ proof: modified, result: res });
      emitDemoEvent(res.verified ? "proof-verified" : "proof-rejected", {
        claim: payload.claim,
        threshold: payload.threshold,
        httpStatus: res.httpStatus,
        verifyTimeMs: res.verifyTimeMs ?? null,
        tampered: true,
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setTamperBusy(false);
    }
  }

  return (
    <section className="surface-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-[15px] font-semibold tracking-tight text-fg">Groth16 proof verification</h3>
          <p className="mt-0.5 text-xs text-sub">
            Verifies the exact public proof received from the patient side. No private value is present.
          </p>
        </div>
        <Badge tone="cyan">Doctor side</Badge>
      </div>

      {error ? (
        <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300/25 bg-amber-300/[0.05] px-3.5 py-2.5 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      ) : null}

      {!payload ? (
        <div className="mt-4 flex flex-col items-start gap-3 rounded-xl border border-dashed border-line/[0.12] p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-sub">
            No proof received yet. Generate a proof in the Patient Locker and select{" "}
            <span className="text-fg">Send Proof to Doctor</span>.
          </p>
          <Button variant="secondary" size="sm" onClick={loadLatest}>
            <RefreshCw className="h-3.5 w-3.5" /> Check for a proof
          </Button>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line/[0.08] bg-line/[0.07] sm:grid-cols-4">
            <div className="bg-surface px-3.5 py-3">
              <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted">Claim</p>
              <p className="mt-1 text-sm font-semibold uppercase text-fg">{payload.claim}</p>
            </div>
            <div className="bg-surface px-3.5 py-3">
              <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted">Threshold</p>
              <p className="mt-1 text-sm font-semibold text-fg">
                {payload.operator} {payload.threshold}
              </p>
            </div>
            <div className="bg-surface px-3.5 py-3">
              <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted">Public signals</p>
              <p className="mt-1 text-sm font-semibold text-fg">{payload.publicSignals.length}</p>
            </div>
            <div className="bg-surface px-3.5 py-3">
              <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted">Disclosure</p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-mint">
                <ShieldCheck className="h-3.5 w-3.5" /> ZKP_ONLY
              </p>
            </div>
          </div>

          <JsonInspector title="Received public proof payload" value={payload} />

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={verifyGenuine} loading={genuineBusy}>
              {genuineBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              {genuineBusy ? "Verifying…" : "Verify genuine proof"}
            </Button>
            <Button variant="secondary" onClick={tamperAndVerify} loading={tamperBusy}>
              {tamperBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileWarning className="h-4 w-4" />}
              {tamperBusy ? "Testing tampered proof…" : "Tamper one coordinate & test"}
            </Button>
          </div>

          {genuine ? <Outcome label="Genuine proof" result={genuine} /> : null}

          {tampered ? (
            <div className="space-y-3 rounded-xl border border-line/[0.08] bg-line/[0.02] p-3.5">
              <p className="text-xs font-semibold text-fg">Tampered proof submission</p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-lg border border-line/[0.08] bg-ink/40 p-3">
                  <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted">Original pi_a[0]</p>
                  <p className="mt-1 break-all font-mono text-[11px] text-fg">{firstCoordinate(payload.proof.pi_a)}</p>
                </div>
                <div className="rounded-lg border border-red-400/20 bg-red-400/[0.04] p-3">
                  <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-red-300">Modified pi_a[0]</p>
                  <p className="mt-1 break-all font-mono text-[11px] text-red-200">{firstCoordinate(tampered.proof.pi_a)}</p>
                </div>
              </div>
              <JsonInspector title="Modified proof sent to the backend" value={tampered.proof} />
              <Outcome label="Tampered proof" result={tampered.result} tampered />
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
