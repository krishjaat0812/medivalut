"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  CalendarClock,
  Check,
  ClipboardList,
  FileText,
  Inbox,
  Radio,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { HealthPill, ModeSwitcher } from "@/components/dashboard/ModeSwitcher";
import { StatusBadge } from "@/components/dashboard/DashboardShell";
import { ProofGenerator } from "@/components/patient/ProofGenerator";
import { ProofVerifier } from "@/components/doctor/ProofVerifier";
import { Badge, EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useToast } from "@/components/ui/Toast";
import { auditApi, consentsApi, errorMessage, patientApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { emitDemoEvent, getDemoEvents, setLatestProof, useDemoEvents, type DemoEvent } from "@/lib/demoBus";
import type { Consent } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { cn, formatDateTime, initials, titleCase } from "@/lib/utils";

function isActive(c: Consent) {
  const s = c.status.toLowerCase();
  if (!["approved", "active", "granted"].includes(s)) return false;
  if (c.expires_at) {
    const t = new Date(c.expires_at).getTime();
    if (!Number.isNaN(t) && t < Date.now()) return false;
  }
  return true;
}

function SyncFeed() {
  const [events, setEvents] = useState<DemoEvent[]>([]);
  useEffect(() => {
    setEvents(getDemoEvents().slice(-3).reverse());
  }, []);
  useDemoEvents(
    useCallback((ev) => {
      setEvents((prev) => [ev, ...prev].slice(0, 3));
    }, [])
  );

  if (events.length === 0) {
    return (
      <div className="flex items-center gap-2 text-[11.5px] text-muted">
        <Radio className="h-3.5 w-3.5" />
        Live sync idle. Approve a request or generate a proof to see both panes react.
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-mint">
        <Radio className="h-3.5 w-3.5 animate-pulse" /> Live sync
      </span>
      {events.map((ev, i) => (
        <span
          key={`${ev.at}-${i}`}
          className="inline-flex items-center gap-1.5 rounded-full border border-mint/20 bg-mint/[0.05] px-2.5 py-0.5 text-[11px] text-sub"
        >
          {titleCase(ev.type)}
          <span className="text-muted">
            {new Date(ev.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
          </span>
        </span>
      ))}
    </div>
  );
}

function PatientPane() {
  const { toast } = useToast();
  const { data: profile } = useApi(() => patientApi.me(), []);
  const { data: pending, loading: pendingLoading, error: pendingError, reload: reloadPending, setData: setPending } = useApi(
    () => consentsApi.pending(),
    []
  );
  const { data: history, reload: reloadHistory, setData: setHistory } = useApi(() => consentsApi.history(), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);

  const pulse = useCallback(() => {
    setFlash(true);
    window.setTimeout(() => setFlash(false), 2400);
  }, []);

  useDemoEvents(
    useCallback(
      (ev) => {
        if (["access-revoked", "record-updated"].includes(ev.type)) {
          reloadHistory();
          reloadPending();
          pulse();
        }
      },
      [reloadHistory, reloadPending, pulse]
    )
  );

  async function decide(c: Consent, kind: "approve" | "deny") {
    setBusy(c.id);
    try {
      if (kind === "approve") {
        await consentsApi.approve(c.id);
        emitDemoEvent("consent-approved", { consent_id: c.id, claim: c.claim ?? null });
      } else {
        await consentsApi.deny(c.id);
        emitDemoEvent("consent-denied", { consent_id: c.id, claim: c.claim ?? null });
      }
      setPending((prev) => (prev ?? []).filter((x) => x.id !== c.id));
      setHistory((prev) => (prev ?? []).map((x) => (x.id === c.id ? { ...x, status: kind === "approve" ? "approved" : "denied" } : x)));
      reloadHistory();
      pulse();
      toast({
        kind: "success",
        title: kind === "approve" ? "Access approved" : "Request denied",
        description: kind === "approve" ? "The doctor pane now shows the approved claim." : "No data was shared.",
      });
    } catch (err) {
      toast({ kind: "error", title: "Action failed", description: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  async function revoke(c: Consent) {
    setBusy(c.id);
    try {
      await consentsApi.revoke(c.id);
      setHistory((prev) => (prev ?? []).map((x) => (x.id === c.id ? { ...x, status: "revoked" } : x)));
      emitDemoEvent("access-revoked", { consent_id: c.id, claim: c.claim ?? null });
      reloadHistory();
      pulse();
      toast({ kind: "success", title: "Access revoked", description: "The doctor pane lost this claim." });
    } catch (err) {
      toast({ kind: "error", title: "Could not revoke", description: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  const activeConsents = useMemo(() => (history ?? []).filter(isActive), [history]);

  return (
    <div className={cn("space-y-4 rounded-3xl border p-4 transition sm:p-5", flash ? "border-mint/40 bg-mint/[0.03]" : "border-line/[0.08]")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-mint/25 bg-mint/[0.08] text-mint">
            <FileText className="h-4 w-4" />
          </span>
          <div>
            <p className="font-display text-[15px] font-semibold text-fg">Patient Locker</p>
            <p className="text-[11px] text-muted">Left pane · private by default</p>
          </div>
        </div>
        <Badge tone="mint">Patient side</Badge>
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line/[0.08] bg-line/[0.07] sm:grid-cols-4">
        {[
          ["Patient", profile?.full_name || profile?.name || "—"],
          ["ABHA ID", profile?.abha_id || "Not returned"],
          ["Hospital", profile?.hospital || "Not returned"],
          ["HL7 FHIR R4", profile?.fhir_r4 === true ? "Supported" : profile?.fhir_r4 === false ? "Off" : "Unknown"],
        ].map(([label, value]) => (
          <div key={label} className="bg-surface px-3 py-2.5">
            <dt className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted">{label}</dt>
            <dd className="mt-0.5 truncate text-xs font-medium text-fg" title={value}>
              {value}
            </dd>
          </div>
        ))}
      </dl>

      {/* Pending requests */}
      <section className="rounded-xl border border-line/[0.08] bg-line/[0.02] p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-fg">
            <Inbox className="h-3.5 w-3.5 text-amber-200" /> Pending access requests
          </p>
          <span className="text-[11px] text-muted">{pending?.length ?? 0} open</span>
        </div>
        {pendingError ? (
          <ErrorState title="Could not load requests" message={pendingError} onRetry={reloadPending} />
        ) : pendingLoading ? (
          <Skeleton className="h-16 w-full rounded-xl" />
        ) : (pending?.length ?? 0) === 0 ? (
          <p className="rounded-lg border border-dashed border-line/[0.1] px-3 py-2.5 text-[11.5px] text-muted">
            No pending requests. Ask the doctor pane to send one, or use Doctor View → Patient Requests.
          </p>
        ) : (
          <ul className="space-y-2">
            {pending!.map((c) => (
              <li key={c.id} className="rounded-lg border border-line/[0.08] bg-ink/30 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-fg">
                      {c.doctor_name || "Doctor"} · {titleCase(c.claim || c.scope || "Health claim")}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {c.purpose || "No purpose stated"} · expires {c.expires_at ? formatDateTime(c.expires_at) : "not stated"}
                    </p>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <Button size="sm" loading={busy === c.id} onClick={() => decide(c, "approve")}>
                    <Check className="h-3.5 w-3.5" /> Approve
                  </Button>
                  <Button size="sm" variant="danger" disabled={busy === c.id} onClick={() => decide(c, "deny")}>
                    <X className="h-3.5 w-3.5" /> Deny
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Active consents */}
      <section className="rounded-xl border border-line/[0.08] bg-line/[0.02] p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-fg">
            <UserCheck className="h-3.5 w-3.5 text-mint" /> Active consents
          </p>
          <span className="text-[11px] text-muted">{activeConsents.length} active</span>
        </div>
        {activeConsents.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line/[0.1] px-3 py-2.5 text-[11.5px] text-muted">
            No active consents. Approve a request to grant one claim.
          </p>
        ) : (
          <ul className="space-y-2">
            {activeConsents.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/[0.08] bg-ink/30 p-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-fg">
                    {c.doctor_name || "Doctor"} · {titleCase(c.claim || c.scope || "Health claim")}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {c.purpose || "No purpose stated"} · expires {c.expires_at ? formatDateTime(c.expires_at) : "not stated"}
                  </p>
                </div>
                <Button size="sm" variant="danger" loading={busy === c.id} onClick={() => revoke(c)}>
                  <Trash2 className="h-3.5 w-3.5" /> Revoke access
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div>
        <p className="mb-2 text-xs font-semibold text-fg">Generate a Groth16 proof</p>
        <ProofGenerator />
      </div>
    </div>
  );
}

function DoctorPane() {
  const { data: history, loading, error, reload } = useApi(() => consentsApi.history(), []);
  const { data: logs, reload: reloadLogs } = useApi(() => auditApi.logs(), []);
  const [flash, setFlash] = useState(false);
  const [lastEvent, setLastEvent] = useState<string | null>(null);

  const flashFor = useCallback((type: string) => {
    setLastEvent(type);
    setFlash(true);
    window.setTimeout(() => setFlash(false), 2400);
  }, []);

  useDemoEvents(
    useCallback(
      (ev) => {
        if (["consent-approved", "consent-denied", "access-revoked", "proof-sent"].includes(ev.type)) {
          reload();
          reloadLogs();
          flashFor(ev.type);
        } else if (["proof-verified", "proof-rejected"].includes(ev.type)) {
          reloadLogs();
          flashFor(ev.type);
        }
      },
      [reload, reloadLogs, flashFor]
    )
  );

  const approved = useMemo(() => (history ?? []).filter(isActive), [history]);
  const recentLogs = (logs ?? []).slice(0, 4);

  return (
    <div className={cn("space-y-4 rounded-3xl border p-4 transition sm:p-5", flash ? "border-cyan/40 bg-cyan/[0.03]" : "border-line/[0.08]")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan/25 bg-cyan/[0.08] text-cyan">
            <Stethoscope className="h-4 w-4" />
          </span>
          <div>
            <p className="font-display text-[15px] font-semibold text-fg">Doctor Verifier Portal</p>
            <p className="text-[11px] text-muted">Right pane · patient-approved data only</p>
          </div>
        </div>
        <Badge tone="cyan">Doctor side</Badge>
      </div>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line/[0.08] bg-line/[0.07] sm:grid-cols-4">
        <div className="bg-surface px-3 py-2.5">
          <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted">Authorized hospital feed</p>
          <p className="mt-0.5 text-sm font-semibold text-fg">{approved.length}</p>
        </div>
        <div className="bg-surface px-3 py-2.5">
          <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted">Feed policy</p>
          <p className="mt-0.5 text-xs font-semibold text-mint">Patient-approved only</p>
        </div>
        <div className="bg-surface px-3 py-2.5">
          <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted">Disclosure</p>
          <p className="mt-0.5 text-xs font-semibold text-mint">ZKP_ONLY</p>
        </div>
        <div className="bg-surface px-3 py-2.5">
          <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted">Last sync</p>
          <p className="mt-0.5 truncate text-xs font-semibold text-fg">{lastEvent ? titleCase(lastEvent) : "—"}</p>
        </div>
      </div>

      {/* Approved records */}
      <section className="rounded-xl border border-line/[0.08] bg-line/[0.02] p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-fg">
            <ClipboardList className="h-3.5 w-3.5 text-mint" /> Patient-approved feed
          </p>
          <Button size="sm" variant="secondary" onClick={reload}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
        {error ? (
          <ErrorState title="Could not load the doctor feed" message={error} onRetry={reload} />
        ) : loading ? (
          <Skeleton className="h-16 w-full rounded-xl" />
        ) : approved.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line/[0.1] px-3 py-3">
            <EmptyState
              icon={<Inbox className="h-5 w-5" />}
              title="No approved records yet"
              description="Approve a request on the patient side. Only approved claims appear here. AIIMS sensitive records never enter this feed."
            />
          </div>
        ) : (
          <ul className="space-y-2">
            {approved.map((c) => (
              <li
                key={c.id}
                className={cn(
                  "rounded-lg border bg-ink/30 p-3 transition",
                  flash ? "border-cyan/40 ring-1 ring-cyan/20" : "border-line/[0.08]"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-fg">
                      {c.patient_name || "Patient"} · {titleCase(c.claim || c.scope || "Health claim")}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
                      <span>Purpose: {c.purpose || "not stated"}</span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="h-3 w-3" />
                        Expires {c.expires_at ? formatDateTime(c.expires_at) : "not stated"}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="mint">ZKP_ONLY</Badge>
                    <StatusBadge status={c.status} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ProofVerifier />

      {/* Audit timeline */}
      <section className="rounded-xl border border-line/[0.08] bg-line/[0.02] p-4">
        <p className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-fg">
          <Activity className="h-3.5 w-3.5 text-cyan" /> Audit events
        </p>
        {recentLogs.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line/[0.1] px-3 py-2.5 text-[11.5px] text-muted">
            No audit events returned by the backend yet.
          </p>
        ) : (
          <ol className="relative space-y-3 before:absolute before:left-[6px] before:top-2 before:h-[calc(100%-14px)] before:w-px before:bg-line/[0.08]">
            {recentLogs.map((log) => (
              <li key={log.id || `${log.action}-${log.created_at}`} className="relative flex gap-3 pl-5">
                <span className="absolute left-0 top-1.5 h-[13px] w-[13px] rounded-full border border-line/[0.1] bg-surface">
                  <span className="absolute inset-[3px] rounded-full bg-cyan" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-fg">{titleCase(log.action)}</p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {formatDateTime(log.created_at)}
                    {log.actor ? ` · ${log.actor}` : ""}
                  </p>
                  {log.details ? <p className="mt-0.5 text-[11px] text-sub">{log.details}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

export default function DemoPage() {
  const router = useRouter();
  const { user, ready } = useAuth();

  useEffect(() => {
    if (ready && !user) router.replace("/login");
  }, [ready, user, router]);

  if (!ready || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ink">
        <div className="flex flex-col items-center gap-3">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-line/[0.12] border-t-mint" />
          <p className="text-xs text-muted">{ready ? "Redirecting…" : "Opening demo mode…"}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ink">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_60%_100%_at_50%_0%,rgba(98,230,196,0.06),transparent)]" />

      <header className="sticky top-0 z-40 border-b border-line/[0.06] bg-ink/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-7">
          <div className="flex items-center gap-3">
            <Logo href="/" />
            <ModeSwitcher current="demo" className="hidden sm:grid" />
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden lg:block">
              <HealthPill />
            </div>
            <div className="lg:hidden">
              <HealthPill compact />
            </div>
            <ThemeToggle />
            <span className="inline-flex items-center gap-2 rounded-full border border-line/[0.08] bg-line/[0.03] py-1 pl-1 pr-3 text-xs text-sub">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-mint/15 text-[10px] font-semibold text-mint">
                {initials(user.name)}
              </span>
              <span className="max-w-[140px] truncate">{user.name}</span>
            </span>
          </div>
        </div>
        <div className="border-t border-line/[0.05] px-4 py-2 sm:hidden">
          <ModeSwitcher current="demo" />
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] px-4 py-6 sm:px-7 sm:py-8">
        <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-[-0.025em] text-fg sm:text-[28px]">
              Split-Screen Demo
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-sub">
              The Patient Locker on the left and the Doctor Verifier Portal on the right. Both panes react to the
              same real backend calls: consent approval, proof generation, proof verification and revocation.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/patient" className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line/[0.12] px-3.5 text-xs font-medium text-fg transition hover:bg-line/[0.06]">
              Patient View <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link href="/doctor" className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line/[0.12] px-3.5 text-xs font-medium text-fg transition hover:bg-line/[0.06]">
              Doctor View <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setLatestProof(null);
                try {
                  window.sessionStorage.removeItem("mv_demo_events");
                } catch {
                  /* ignore */
                }
                window.dispatchEvent(new CustomEvent("mv:demo-event", { detail: { type: "access-revoked", at: new Date().toISOString() } }));
              }}
              title="Clears the local proof preview and local event feed. It does not change backend data."
            >
              Clear local view
            </Button>
          </div>
        </div>

        <div className="surface-card mb-5 px-4 py-3">
          <SyncFeed />
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
            <PatientPane />
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.08 }}>
            <DoctorPane />
          </motion.div>
        </div>

        <p className="mt-5 flex items-start gap-2 text-[11px] leading-relaxed text-muted">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
          The doctor pane receives only public proof data and approved claims. Private values and AIIMS sensitive
          records stay on the patient side and never enter the doctor payload.
        </p>
      </main>
    </div>
  );
}
