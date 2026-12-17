"use client";

import { useState } from "react";
import { Building2, Eye, EyeOff, FileText, LockKeyhole, ShieldOff } from "lucide-react";
import { Section } from "@/components/dashboard/Widgets";
import { Badge, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { JsonInspector } from "@/components/ui/JsonInspector";
import { errorMessage, recordsApi } from "@/lib/api";
import { emitDemoEvent } from "@/lib/demoBus";
import { SYNTHETIC_DISCLAIMER, SYNTHETIC_RECORDS } from "@/lib/syntheticRecords";
import type { HealthRecord, RecordAuthorization } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { formatDate, titleCase } from "@/lib/utils";

const AUTH_OPTIONS: { value: RecordAuthorization; label: string }[] = [
  { value: "hidden", label: "HIDDEN" },
  { value: "zkp_only", label: "ZKP ONLY" },
  { value: "full_record", label: "FULL RECORD" },
];

const AUTH_TONE: Record<RecordAuthorization, "neutral" | "mint" | "cyan"> = {
  hidden: "neutral",
  zkp_only: "mint",
  full_record: "cyan",
};

function authLabel(auth?: RecordAuthorization): string {
  return AUTH_OPTIONS.find((o) => o.value === auth)?.label ?? "UNKNOWN";
}

/**
 * Hospital record cards with FHIR details and per-record authorization.
 * Backend records come from GET /records. The four synthetic hospital cards
 * are labelled as synthetic demo data and are never merged into backend data.
 */
export function HospitalRecords({ hideSynthetic = false }: { hideSynthetic?: boolean }) {
  const { data: backend, loading, error, reload, setData } = useApi<HealthRecord[]>(() => recordsApi.list(), []);
  const [synthetic, setSynthetic] = useState<HealthRecord[]>(SYNTHETIC_RECORDS);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  function patchSynthetic(id: string, patch: Partial<HealthRecord>) {
    setSynthetic((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  async function changeAuthorization(record: HealthRecord, isSynthetic: boolean, auth: RecordAuthorization) {
    setNotice(null);
    if (isSynthetic) {
      patchSynthetic(record.id, { authorization: auth });
      if (auth === "hidden") setRevealed((p) => ({ ...p, [record.id]: false }));
      emitDemoEvent("record-updated", { record_id: record.id, authorization: auth, synthetic: true });
      return;
    }
    setBusyId(record.id);
    try {
      const updated = await recordsApi.updateAuthorization(record.id, auth);
      setData((prev) =>
        (prev ?? []).map((r) => (r.id === record.id ? { ...r, ...updated, authorization: updated.authorization ?? auth } : r))
      );
      emitDemoEvent("record-updated", { record_id: record.id, authorization: auth });
      setNotice({ kind: "success", text: `${record.title}: authorization set to ${authLabel(auth)}.` });
    } catch (err) {
      setNotice({ kind: "error", text: errorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function revoke(record: HealthRecord, isSynthetic: boolean) {
    setNotice(null);
    if (isSynthetic) {
      patchSynthetic(record.id, { authorization: "hidden", status: "revoked" });
      setRevealed((p) => ({ ...p, [record.id]: false }));
      emitDemoEvent("access-revoked", { record_id: record.id, hospital: record.hospital, synthetic: true });
      return;
    }
    setBusyId(record.id);
    try {
      await recordsApi.revokeAccess(record.id);
      setData((prev) =>
        (prev ?? []).map((r) =>
          r.id === record.id ? { ...r, authorization: "hidden", status: "revoked" } : r
        )
      );
      emitDemoEvent("access-revoked", { record_id: record.id, hospital: record.hospital });
      setNotice({ kind: "success", text: `Access to ${record.title} was revoked.` });
    } catch (err) {
      setNotice({ kind: "error", text: errorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  function renderCard(r: HealthRecord, isSynthetic: boolean) {
    const auth = r.authorization;
    const sensitiveLocked = !!r.sensitive && auth === "hidden" && !revealed[r.id];
    const busy = busyId === r.id;
    const canControl = isSynthetic || !!auth;
    return (
      <article key={`${isSynthetic ? "syn" : "api"}-${r.id}`} className="rounded-xl border border-line/[0.08] bg-line/[0.02] p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line/[0.09] bg-line/[0.03] text-cyan">
              {r.sensitive ? <LockKeyhole className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium text-fg">{r.title}</p>
                {r.sensitive ? <Badge tone="red">Sensitive · AIIMS</Badge> : null}
                {r.status === "revoked" ? <Badge tone="red">Access revoked</Badge> : null}
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-sub">
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3 w-3 text-muted" />
                  {r.hospital || "Hospital not stated"}
                </span>
                {r.fhir_resource_type ? <span>· FHIR {r.fhir_resource_type}</span> : null}
                {r.fhir_resource_id ? <span>· {r.fhir_resource_id}</span> : null}
              </p>
              <p className="mt-1 text-[11px] text-muted">
                {[titleCase(r.category), formatDate(r.created_at)].filter((v) => v && v !== "—").join(" · ")}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {auth ? <Badge tone={AUTH_TONE[auth]}>{authLabel(auth)}</Badge> : <Badge>Policy not returned</Badge>}
          </div>
        </div>

        {sensitiveLocked ? (
          <div className="mt-3 flex flex-col gap-3 rounded-xl border border-amber-300/20 bg-amber-300/[0.04] p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" />
              <div>
                <p className="text-xs font-medium text-fg">Sensitive AIIMS record is hidden by default</p>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-sub">
                  Its FHIR JSON stays masked on this screen until you reveal it. Doctors never receive it without
                  your approval.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRevealed((p) => ({ ...p, [r.id]: true }))}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line/[0.12] px-3 text-xs font-medium text-fg transition hover:bg-line/[0.06]"
            >
              <Eye className="h-3.5 w-3.5" /> Reveal on patient side
            </button>
          </div>
        ) : (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line/[0.06] pt-3">
              {canControl ? (
                <>
                  <label htmlFor={`auth-${r.id}`} className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
                    Authorization
                  </label>
                  <select
                    id={`auth-${r.id}`}
                    value={auth ?? "hidden"}
                    disabled={busy}
                    onChange={(e) => changeAuthorization(r, isSynthetic, e.target.value as RecordAuthorization)}
                    className="field h-8 w-auto rounded-lg px-2.5 py-1 text-xs"
                  >
                    {AUTH_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => revoke(r, isSynthetic)}
                    disabled={busy || r.status === "revoked"}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-400/25 bg-red-400/[0.07] px-2.5 text-xs font-medium text-red-300 transition hover:bg-red-400/[0.14] disabled:opacity-50"
                  >
                    <ShieldOff className="h-3.5 w-3.5" /> Revoke Access
                  </button>
                </>
              ) : (
                <span className="text-[11px] text-muted">Authorization is set by backend policy for this record.</span>
              )}
              {r.sensitive && revealed[r.id] ? (
                <button
                  type="button"
                  onClick={() => setRevealed((p) => ({ ...p, [r.id]: false }))}
                  className="ml-auto inline-flex items-center gap-1 text-[11px] text-sub hover:text-fg"
                >
                  <EyeOff className="h-3 w-3" /> Hide again
                </button>
              ) : null}
            </div>

            {r.fhir ? (
              <JsonInspector
                className="mt-3"
                title={`FHIR JSON · ${r.fhir_resource_type ?? "resource"} ${r.fhir_resource_id ?? ""}`.trim()}
                value={r.fhir}
              />
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-line/[0.1] px-3.5 py-2.5 text-[11px] text-muted">
                FHIR JSON was not returned by the backend for this record.
              </p>
            )}
          </>
        )}
      </article>
    );
  }

  return (
    <Section
      title="Hospital records & FHIR"
      description="Records linked to your ABHA identity across connected hospitals. Choose what each record may reveal."
    >
      {notice ? (
        <div
          role="alert"
          className={`mb-4 rounded-xl border px-3.5 py-2.5 text-xs ${
            notice.kind === "error"
              ? "border-red-400/25 bg-red-400/[0.06] text-red-200"
              : "border-mint/25 bg-mint/[0.06] text-mint"
          }`}
        >
          {notice.text}
        </div>
      ) : null}

      {/* Backend records */}
      <div>
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">From your vault</p>
          <span className="text-[11px] text-muted">GET /records</span>
        </div>
        {error ? (
          <ErrorState title="Could not load vault records" message={error} onRetry={reload} />
        ) : loading ? (
          <div className="space-y-2.5">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        ) : (backend?.length ?? 0) === 0 ? (
          <p className="rounded-xl border border-dashed border-line/[0.1] px-3.5 py-3 text-xs leading-relaxed text-muted">
            The backend returned no records yet. Upload a record from My Health Records, or use the synthetic demo
            records below.
          </p>
        ) : (
          <div className="space-y-2.5">{backend!.map((r) => renderCard(r, false))}</div>
        )}
      </div>

      {/* Synthetic records */}
      {hideSynthetic ? null : (
        <div className="mt-5 border-t border-line/[0.07] pt-4">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Synthetic hospital records</p>
            <Badge tone="amber">Synthetic demo data</Badge>
          </div>
          <p className="mb-3 text-[11.5px] leading-relaxed text-muted">{SYNTHETIC_DISCLAIMER}</p>
          <div className="space-y-2.5">{synthetic.map((r) => renderCard(r, true))}</div>
        </div>
      )}
    </Section>
  );
}
