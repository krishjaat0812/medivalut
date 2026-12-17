"use client";

import { useCallback, useState } from "react";
import { Activity, CheckCircle2, Clock, FileKey2, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/dashboard/DashboardShell";
import { Section } from "@/components/dashboard/Widgets";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { auditApi, errorMessage } from "@/lib/api";
import type { AuditVerification } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { useDemoEvents } from "@/lib/demoBus";
import { formatDateTime, titleCase } from "@/lib/utils";

function eventMeta(action: string) {
  const a = action.toLowerCase();
  if (a.includes("unauthor") || a.includes("forbidden") || a.includes("tamper")) {
    return { icon: ShieldAlert, tone: "border-red-400/25 bg-red-400/[0.06] text-red-300" };
  }
  if (a.includes("revok") || a.includes("deny") || a.includes("denied")) {
    return { icon: ShieldAlert, tone: "border-amber-300/25 bg-amber-300/[0.06] text-amber-200" };
  }
  if (a.includes("proof") || a.includes("zk") || a.includes("verif")) {
    return { icon: ShieldCheck, tone: "border-mint/25 bg-mint/[0.06] text-mint" };
  }
  return { icon: FileKey2, tone: "border-line/[0.08] bg-line/[0.03] text-mint" };
}

export default function PatientAuditPage() {
  const { data, loading, error, reload } = useApi(() => auditApi.logs(), []);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<AuditVerification | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const refreshOnDemoEvent = useCallback(() => reload(), [reload]);
  useDemoEvents(refreshOnDemoEvent);

  async function verifyTrail() {
    setVerifying(true);
    setVerifyResult(null);
    setVerifyError(null);
    try {
      setVerifyResult(await auditApi.verify());
    } catch (err) {
      setVerifyError(errorMessage(err));
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Activity & Audit"
        description="Every action on your vault is recorded in a tamper-evident audit trail. Check its integrity at any time."
      />

      <Section
        title="Audit trail integrity"
        description="Runs the backend hash-chain check over your audit log."
        action={
          <Button size="sm" variant="secondary" onClick={verifyTrail} loading={verifying}>
            <RefreshCw className="h-3.5 w-3.5" />
            Verify trail
          </Button>
        }
        className="mb-5"
      >
        {verifyResult ? (
          <div
            role="status"
            className={`flex items-start gap-3 rounded-xl border p-4 ${
              verifyResult.valid ? "border-mint/30 bg-mint/[0.06]" : "border-red-400/30 bg-red-400/[0.06]"
            }`}
          >
            {verifyResult.valid ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-mint" />
            ) : (
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-300" />
            )}
            <div>
              <p className={`text-sm font-semibold ${verifyResult.valid ? "text-mint" : "text-red-300"}`}>
                {verifyResult.valid ? "Audit trail is intact" : "Audit trail check failed"}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-sub">
                {verifyResult.message ||
                  (verifyResult.valid
                    ? "No tampering detected in the recorded history."
                    : "The backend did not confirm the integrity of the audit trail.")}
                {typeof verifyResult.checked === "number" ? ` · ${verifyResult.checked} entries checked.` : ""}
              </p>
            </div>
          </div>
        ) : verifyError ? (
          <div role="alert" className="rounded-xl border border-amber-300/25 bg-amber-300/[0.05] px-3.5 py-3 text-xs text-amber-200">
            {verifyError}
          </div>
        ) : (
          <p className="text-xs leading-relaxed text-sub">
            Select <span className="text-fg">Verify trail</span> to ask the backend to check the hash chain of your
            audit log. The result is shown exactly as returned.
          </p>
        )}
      </Section>

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading ? (
        <div className="space-y-2.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : (data?.length ?? 0) === 0 ? (
        <div className="surface-card p-6">
          <EmptyState
            icon={<Activity className="h-5 w-5" />}
            title="No audit entries yet"
            description="When records are uploaded, consents change, or proofs are verified, each event is written here."
          />
        </div>
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="hidden grid-cols-[1.2fr_1fr_0.9fr_1.4fr] gap-4 border-b border-line/[0.07] px-5 py-3 text-[11px] font-medium uppercase tracking-[0.12em] text-muted md:grid">
            <span>Action</span>
            <span>Actor</span>
            <span>When</span>
            <span>Details and hash</span>
          </div>
          <ul className="divide-y divide-line/[0.05]">
            {data!.map((log) => {
              const meta = eventMeta(log.action);
              const Icon = meta.icon;
              return (
              <li key={log.id || `${log.action}-${log.created_at}`} className="grid gap-2 px-5 py-4 md:grid-cols-[1.2fr_1fr_0.9fr_1.4fr] md:items-start md:gap-4">
                <div className="flex items-start gap-2.5">
                  <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${meta.tone}`}>
                    <Icon className="h-3 w-3" />
                  </span>
                  <span className="text-[13px] font-medium text-fg">{titleCase(log.action)}</span>
                </div>
                <div className="pl-8 text-xs text-sub md:pl-0">
                  {log.actor || "System"}
                  {log.actor_role ? <span className="text-muted"> · {titleCase(log.actor_role)}</span> : null}
                </div>
                <div className="flex items-center gap-1.5 pl-8 text-xs text-muted md:pl-0">
                  <Clock className="h-3 w-3 shrink-0" />
                  {formatDateTime(log.created_at)}
                </div>
                <div className="pl-8 text-xs text-sub md:pl-0">
                  {log.details ? <p className="leading-relaxed">{log.details}</p> : null}
                  {log.target ? <p className="mt-0.5 text-muted">Target: {log.target}</p> : null}
                  {log.hash ? (
                    <p className="mt-1 inline-flex max-w-full items-center gap-1 rounded-md border border-line/[0.07] bg-line/[0.02] px-1.5 py-0.5 font-mono text-[10px] text-muted">
                      <ShieldCheck className="h-2.5 w-2.5 shrink-0 text-mint" />
                      <span className="truncate">{log.hash}</span>
                    </p>
                  ) : null}
                </div>
              </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
