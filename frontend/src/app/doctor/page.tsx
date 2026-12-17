"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, CalendarClock, CheckCircle2, Clock, ClipboardList, History, Inbox, Send, ShieldCheck, XCircle } from "lucide-react";
import { PageHeader, StatusBadge } from "@/components/dashboard/DashboardShell";
import { Section, StatCard } from "@/components/dashboard/Widgets";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { consentsApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useApi } from "@/lib/useApi";
import { formatDateTime, titleCase } from "@/lib/utils";

export default function DoctorOverviewPage() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi(
    async () => {
      const [pending, history] = await Promise.allSettled([consentsApi.pending(), consentsApi.history()]);
      if (pending.status === "rejected" && history.status === "rejected") throw pending.reason;
      return {
        pending: pending.status === "fulfilled" ? pending.value : [],
        history: history.status === "fulfilled" ? history.value : [],
      };
    },
    []
  );

  const stats = useMemo(() => {
    const list = data?.history ?? [];
    return {
      pending: (data?.pending ?? []).length,
      approved: list.filter((c) => ["approved", "active", "granted"].includes(c.status.toLowerCase())).length,
      denied: list.filter((c) => ["denied", "revoked", "rejected", "expired"].includes(c.status.toLowerCase())).length,
      total: list.length,
    };
  }, [data]);

  const recent = (data?.history ?? []).slice(0, 5);
  const firstName = (user?.name || "Doctor").split(" ")[0];

  return (
    <div>
      <PageHeader
        title={`Welcome, ${firstName}`}
        description="Request access to a specific claim, verify proofs, and see only what each patient approved."
        action={
          <Link
            href="/doctor/requests"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-mint to-cyan px-4 text-sm font-semibold text-[#04121a] transition hover:brightness-110"
          >
            <Send className="h-4 w-4" />
            New request
          </Link>
        }
      />

      {error ? (
        <div className="mb-5">
          <ErrorState message={error} onRetry={reload} />
        </div>
      ) : null}

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Open requests" value={stats.pending} hint="Waiting for patient decision" icon={Inbox} tone="amber" loading={loading} delay={0.02} />
        <StatCard label="Approved consents" value={stats.approved} hint="Patients who shared a claim" icon={CheckCircle2} loading={loading} delay={0.08} />
        <StatCard label="Denied or revoked" value={stats.denied} hint="Access not available" icon={XCircle} tone="cyan" loading={loading} delay={0.14} />
        <StatCard label="Authorized hospital feed" value={stats.approved} hint="Patient-approved records only" icon={ShieldCheck} tone="cyan" loading={loading} delay={0.2} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <Section
          title="Recent requests"
          description="Latest consent requests you sent to patients."
          action={
            <Link href="/doctor/history" className="inline-flex items-center gap-1 text-xs font-medium text-mint hover:underline">
              Access history <ArrowRight className="h-3 w-3" />
            </Link>
          }
        >
          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : recent.length === 0 ? (
            <EmptyState
              icon={<History className="h-5 w-5" />}
              title="No requests yet"
              description="Send a request for a specific claim. The patient sees exactly what you asked for before approving."
              action={
                <Link href="/doctor/requests" className="text-xs font-medium text-mint hover:underline">
                  Request patient access
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-line/[0.05]">
              {recent.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-fg">
                      {titleCase(c.claim || c.scope || c.requested_information || "Health claim")}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                      <Clock className="h-3 w-3" />
                      {formatDateTime(c.created_at)}
                      {c.patient_name ? <span>· {c.patient_name}</span> : null}
                    </p>
                  </div>
                  <StatusBadge status={c.status} />
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="Verify a proof"
          description="Confirm a patient's claim without seeing the private value."
        >
          <div className="flex items-start gap-3 rounded-xl border border-mint/20 bg-mint/[0.05] p-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-mint/25 bg-mint/10 text-mint">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-medium text-fg">Zero-knowledge verification</p>
              <p className="mt-1 text-xs leading-relaxed text-sub">
                A proof confirms a fact, such as a lab value being above a threshold. The actual number stays private
                to the patient. Results come from the backend verifier.
              </p>
            </div>
          </div>
          <Link
            href="/doctor/proofs"
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl border border-line/[0.12] px-3.5 text-xs font-medium text-fg transition hover:bg-line/[0.06]"
          >
            Open proof verification <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Section>
      </div>

      <Section
        title="Patient-approved records"
        description="Only claims a patient approved appear here. AIIMS sensitive records never enter this feed."
        action={
          <Link href="/doctor/history" className="inline-flex items-center gap-1 text-xs font-medium text-mint hover:underline">
            Access history <ArrowRight className="h-3 w-3" />
          </Link>
        }
        className="mt-5"
      >
        {loading ? (
          <div className="space-y-3">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : (data?.history ?? []).filter((c) => ["approved", "active", "granted"].includes(c.status.toLowerCase())).length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title="No approved records yet"
            description="When a patient approves your request, the claim appears here with its purpose, expiry and disclosure mode."
          />
        ) : (
          <ul className="space-y-2.5">
            {(data?.history ?? [])
              .filter((c) => ["approved", "active", "granted"].includes(c.status.toLowerCase()))
              .map((c) => (
                <li key={c.id} className="rounded-xl border border-line/[0.08] bg-line/[0.02] p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-fg">
                        {c.patient_name || "Patient"} · {titleCase(c.claim || c.scope || c.requested_information || "Health claim")}
                      </p>
                      <p className="mt-1 flex items-start gap-1.5 text-xs text-sub">
                        <ClipboardList className="mt-0.5 h-3 w-3 shrink-0 text-muted" />
                        Requested purpose: {c.purpose || "Not stated"}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="h-3 w-3" />
                          {c.expires_at ? `Expires ${formatDateTime(c.expires_at)}` : "No expiry stated"}
                        </span>
                        {c.created_at ? <span>Approved request from {formatDateTime(c.created_at)}</span> : null}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full border border-mint/25 bg-mint/10 px-2.5 py-0.5 text-[11px] font-medium text-mint"
                        title="Consent allows zero-knowledge proof verification only. The underlying record stays private."
                      >
                        <ShieldCheck className="h-3 w-3" /> ZKP_ONLY
                      </span>
                      <StatusBadge status={c.status} />
                    </div>
                  </div>
                </li>
              ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
