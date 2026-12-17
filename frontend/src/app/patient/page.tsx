"use client";

import Link from "next/link";
import { useMemo } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  Braces,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  IdCard,
  Inbox,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { PageHeader, StatusBadge } from "@/components/dashboard/DashboardShell";
import { Section, StatCard } from "@/components/dashboard/Widgets";
import { HospitalRecords } from "@/components/patient/HospitalRecords";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { auditApi, consentsApi, patientApi, recordsApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useApi } from "@/lib/useApi";
import type { PatientProfile } from "@/lib/types";
import { formatDateTime, titleCase } from "@/lib/utils";

interface OverviewData {
  records: Awaited<ReturnType<typeof recordsApi.list>>;
  pending: Awaited<ReturnType<typeof consentsApi.pending>>;
  history: Awaited<ReturnType<typeof consentsApi.history>>;
  logs: Awaited<ReturnType<typeof auditApi.logs>>;
  profile: PatientProfile | null;
}

export default function PatientOverviewPage() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi<OverviewData>(async () => {
    const [records, pending, history, logs, profile] = await Promise.allSettled([
      recordsApi.list(),
      consentsApi.pending(),
      consentsApi.history(),
      auditApi.logs(),
      patientApi.me(),
    ]);
    const firstErr = [records, pending, history, logs].find((r) => r.status === "rejected");
    if (firstErr && firstErr.status === "rejected") {
      // Throw only if every call failed; partial data still shows what we have.
      const allFailed = [records, pending, history, logs].every((r) => r.status === "rejected");
      if (allFailed) throw firstErr.reason;
    }
    return {
      records: records.status === "fulfilled" ? records.value : [],
      pending: pending.status === "fulfilled" ? pending.value : [],
      history: history.status === "fulfilled" ? history.value : [],
      logs: logs.status === "fulfilled" ? logs.value : [],
      profile: profile.status === "fulfilled" ? profile.value : null,
    };
  });

  const activeConsents = useMemo(
    () =>
      (data?.history ?? []).filter((c) => {
        const s = c.status.toLowerCase();
        if (s !== "approved" && s !== "active" && s !== "granted") return false;
        if (c.expires_at) {
          const t = new Date(c.expires_at).getTime();
          if (!Number.isNaN(t) && t < Date.now()) return false;
        }
        return true;
      }),
    [data]
  );

  const firstName = (user?.name || "there").split(" ")[0];
  const recentLogs = (data?.logs ?? []).slice(0, 6);

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description="Your vault is private by default. Review records, approve what matters, and verify proofs without exposing values."
        action={
          <Link
            href="/patient/records"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-mint to-cyan px-4 text-sm font-semibold text-[#04121a] transition hover:brightness-110"
          >
            Upload record
            <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />

      {error ? (
        <div className="mb-6">
          <ErrorState message={error} onRetry={reload} />
        </div>
      ) : null}

      {/* Vault status strip */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="surface-card relative mb-5 overflow-hidden p-5 sm:p-6"
      >
        <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-mint/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-mint/25 bg-mint/[0.08] text-mint">
              <ShieldCheck className="h-5 w-5" />
              <span className="absolute inset-0 rounded-2xl border border-mint/25 animate-pulse-ring" />
            </span>
            <div>
              <p className="font-display text-[16px] font-semibold text-fg">Health vault status</p>
              <p className="mt-1 text-sm text-sub">
                {loading
                  ? "Checking your vault…"
                  : `${data?.records.length ?? 0} record${(data?.records.length ?? 0) === 1 ? "" : "s"} stored · ${activeConsents.length} active consent${activeConsents.length === 1 ? "" : "s"} · ${data?.pending.length ?? 0} pending request${(data?.pending.length ?? 0) === 1 ? "" : "s"}`}
              </p>
            </div>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-mint/25 bg-mint/10 px-3 py-1 text-xs font-medium text-mint">
            <span className="h-1.5 w-1.5 rounded-full bg-mint" />
            Protected
          </span>
        </div>
      </motion.div>

      {/* ABHA identity & interoperability strip */}
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {[
          {
            icon: IdCard,
            label: "Patient ABHA identifier",
            value: data?.profile?.abha_id,
            hint: "Returned by GET /patients/me",
            fallback: "Not returned by backend",
          },
          {
            icon: Building2,
            label: "Connected hospital",
            value: data?.profile?.hospital,
            hint: "Primary linked care provider",
            fallback: "Not returned by backend",
          },
          {
            icon: Braces,
            label: "HL7 FHIR R4 interoperability",
            value:
              data?.profile?.fhir_r4 === true
                ? "FHIR R4 supported"
                : data?.profile?.fhir_r4 === false
                  ? "FHIR R4 off"
                  : undefined,
            hint: "FHIR resource records below",
            fallback: "Status not returned",
          },
        ].map(({ icon: Icon, label, value, hint, fallback }) => (
          <div key={label} className="surface-card flex items-start gap-3 p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-mint/20 bg-mint/[0.07] text-mint">
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">{label}</p>
              {loading ? (
                <Skeleton className="mt-1.5 h-4 w-32" />
              ) : (
                <p className="mt-1 truncate text-sm font-medium text-fg">{value || fallback}</p>
              )}
              <p className="mt-0.5 text-[11px] text-muted">{hint}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Stats */}
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Total records"
          value={data?.records.length ?? 0}
          hint="Health documents in your vault"
          icon={FileText}
          loading={loading}
          delay={0.02}
        />
        <StatCard
          label="Active consents"
          value={activeConsents.length}
          hint="Approved and not expired"
          icon={UserCheck}
          tone="cyan"
          loading={loading}
          delay={0.08}
        />
        <StatCard
          label="Pending requests"
          value={data?.pending.length ?? 0}
          hint="Waiting for your decision"
          icon={Inbox}
          tone="amber"
          loading={loading}
          delay={0.14}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <Section
          title="Pending access requests"
          description="Read what is requested before you approve."
          action={
            <Link href="/patient/requests" className="inline-flex items-center gap-1 text-xs font-medium text-mint hover:underline">
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          }
        >
          {loading ? (
            <div className="space-y-3">
              {[0, 1].map((i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : (data?.pending.length ?? 0) === 0 ? (
            <EmptyState
              icon={<Inbox className="h-5 w-5" />}
              title="No pending requests"
              description="When a doctor asks for a specific claim, it will appear here with its purpose and expiry."
            />
          ) : (
            <ul className="space-y-3">
              {data!.pending.slice(0, 3).map((c) => (
                <li key={c.id} className="rounded-xl border border-line/[0.08] bg-line/[0.02] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-fg">
                        {c.doctor_name || "A doctor"} wants access
                      </p>
                      <p className="mt-0.5 text-xs text-sub">
                        {titleCase(c.claim || c.scope || c.requested_information || "Health record")}
                      </p>
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                  {c.purpose ? <p className="mt-2 line-clamp-2 text-xs text-muted">{c.purpose}</p> : null}
                  <Link
                    href="/patient/requests"
                    className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-mint hover:underline"
                  >
                    Review request <ArrowRight className="h-3 w-3" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="Recent security activity"
          description="Actions recorded in your audit trail."
          action={
            <Link href="/patient/audit" className="inline-flex items-center gap-1 text-xs font-medium text-mint hover:underline">
              Full audit <ArrowRight className="h-3 w-3" />
            </Link>
          }
        >
          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-11 w-full" />
              ))}
            </div>
          ) : recentLogs.length === 0 ? (
            <EmptyState
              icon={<Activity className="h-5 w-5" />}
              title="No activity yet"
              description="Uploads, consent decisions and proof checks will be listed here."
            />
          ) : (
            <ol className="relative space-y-4 before:absolute before:left-[7px] before:top-2 before:h-[calc(100%-16px)] before:w-px before:bg-line/[0.08]">
              {recentLogs.map((log) => (
                <li key={log.id || `${log.action}-${log.created_at}`} className="relative flex gap-3 pl-6">
                  <span className="absolute left-0 top-1 flex h-[15px] w-[15px] items-center justify-center rounded-full border border-line/[0.1] bg-surface">
                    <span className="h-1.5 w-1.5 rounded-full bg-mint" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-fg">{titleCase(log.action)}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatDateTime(log.created_at)}
                      </span>
                      {log.actor ? <span>· {log.actor}</span> : null}
                    </p>
                    {log.details ? <p className="mt-1 text-xs text-sub">{log.details}</p> : null}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Section>
      </div>

      <div className="mt-5">
        <HospitalRecords />
      </div>

      <div className="mt-5 surface-card flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-mint/20 bg-mint/[0.07] text-mint">
            <CheckCircle2 className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-medium text-fg">Prove a claim without sharing the number</p>
            <p className="mt-0.5 text-xs text-sub">Run a live zero-knowledge check on a private value.</p>
          </div>
        </div>
        <Link
          href="/patient/proofs"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-line/[0.12] px-3.5 text-xs font-medium text-fg transition hover:bg-line/[0.06]"
        >
          Open ZK Proofs <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
