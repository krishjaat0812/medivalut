"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarClock, FileCheck2, ShieldOff, UserCheck } from "lucide-react";
import { PageHeader, StatusBadge } from "@/components/dashboard/DashboardShell";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { consentsApi, errorMessage } from "@/lib/api";
import { emitDemoEvent } from "@/lib/demoBus";
import type { Consent } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { formatDateTime, titleCase } from "@/lib/utils";

const FILTERS = ["all", "active", "pending", "ended"] as const;
type Filter = (typeof FILTERS)[number];

function isActive(c: Consent) {
  const s = c.status.toLowerCase();
  if (!["approved", "active", "granted"].includes(s)) return false;
  if (c.expires_at) {
    const t = new Date(c.expires_at).getTime();
    if (!Number.isNaN(t) && t < Date.now()) return false;
  }
  return true;
}

export default function PatientConsentsPage() {
  const { toast } = useToast();
  const { data, loading, error, reload, setData } = useApi<Consent[]>(() => consentsApi.history(), []);
  const [filter, setFilter] = useState<Filter>("all");
  const [toRevoke, setToRevoke] = useState<Consent | null>(null);
  const [working, setWorking] = useState(false);

  const list = data ?? [];
  const counts = useMemo(
    () => ({
      all: list.length,
      active: list.filter(isActive).length,
      pending: list.filter((c) => c.status.toLowerCase().includes("pend")).length,
      ended: list.filter((c) => !isActive(c) && !c.status.toLowerCase().includes("pend")).length,
    }),
    [list]
  );

  const filtered = list.filter((c) => {
    if (filter === "all") return true;
    if (filter === "active") return isActive(c);
    if (filter === "pending") return c.status.toLowerCase().includes("pend");
    return !isActive(c) && !c.status.toLowerCase().includes("pend");
  });

  async function revoke() {
    if (!toRevoke) return;
    setWorking(true);
    try {
      await consentsApi.revoke(toRevoke.id);
      emitDemoEvent("access-revoked", { consent_id: toRevoke.id, claim: toRevoke.claim ?? null });
      setData((prev) =>
        (prev ?? []).map((c) => (c.id === toRevoke.id ? { ...c, status: "revoked" } : c))
      );
      toast({ kind: "success", title: "Access revoked", description: "The doctor can no longer view this claim." });
      setToRevoke(null);
    } catch (err) {
      toast({ kind: "error", title: "Could not revoke consent", description: errorMessage(err) });
    } finally {
      setWorking(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="My Consents"
        description="A complete record of who was allowed to see what. Revoke active access whenever you change your mind."
      />

      {error ? (
        <div className="mb-5">
          <ErrorState message={error} onRetry={reload} />
        </div>
      ) : null}

      <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Filter consents">
        {FILTERS.map((f) => (
          <button
            key={f}
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium capitalize transition ${
              filter === f
                ? "border-mint/35 bg-mint/10 text-mint"
                : "border-line/[0.09] text-sub hover:border-line/[0.18] hover:text-fg"
            }`}
          >
            {f}
            <span className="rounded-full bg-line/[0.06] px-1.5 text-[10px] text-sub">{counts[f]}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[92px] w-full rounded-2xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface-card p-6">
          <EmptyState
            icon={<FileCheck2 className="h-5 w-5" />}
            title={list.length === 0 ? "No consent records yet" : "No consents in this view"}
            description={
              list.length === 0
                ? "When you approve or deny an access request, the decision and its scope will be recorded here."
                : "Try another filter to see your other consent decisions."
            }
          />
        </div>
      ) : (
        <div className="space-y-2.5">
          <AnimatePresence initial={false}>
            {filtered.map((c) => {
              const active = isActive(c);
              return (
                <motion.div
                  key={c.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="surface-card p-4 sm:p-5"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3.5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line/[0.09] bg-line/[0.03] text-cyan">
                        <UserCheck className="h-4.5 w-4.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-fg">
                          {c.doctor_name || "Doctor access"}{" "}
                          <span className="font-normal text-sub">
                            · {titleCase(c.claim || c.scope || c.requested_information || "Health claim")}
                          </span>
                        </p>
                        {c.purpose ? <p className="mt-1 text-xs text-sub">Purpose: {c.purpose}</p> : null}
                        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                          {c.created_at ? <span>Requested {formatDateTime(c.created_at)}</span> : null}
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="h-3 w-3" />
                            {c.expires_at ? `Expires ${formatDateTime(c.expires_at)}` : "No expiry set"}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
                      <StatusBadge status={c.status} />
                      {active ? (
                        <Button variant="danger" size="sm" onClick={() => setToRevoke(c)}>
                          <ShieldOff className="h-3.5 w-3.5" />
                          Revoke access
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      <Modal
        open={!!toRevoke}
        onClose={() => (working ? null : setToRevoke(null))}
        title="Revoke this access?"
        description="The doctor will lose access right away. This cannot be undone, but they can send a new request."
        footer={
          <>
            <Button variant="ghost" onClick={() => setToRevoke(null)} disabled={working}>
              Keep access
            </Button>
            <Button variant="dangerSolid" onClick={revoke} loading={working}>
              <ShieldOff className="h-4 w-4" /> Revoke access
            </Button>
          </>
        }
      >
        <p className="text-sm text-sub">
          Access for <span className="font-medium text-fg">{toRevoke?.doctor_name || "this doctor"}</span> to{" "}
          <span className="font-medium text-fg">
            {titleCase(toRevoke?.claim || toRevoke?.scope || toRevoke?.requested_information || "this claim")}
          </span>{" "}
          will end immediately.
        </p>
      </Modal>
    </div>
  );
}
