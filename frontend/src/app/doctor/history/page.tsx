"use client";

import { useMemo, useState } from "react";
import { CalendarClock, History, Hospital, UserRound } from "lucide-react";
import { PageHeader, StatusBadge } from "@/components/dashboard/DashboardShell";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { consentsApi } from "@/lib/api";
import type { Consent } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { formatDateTime, titleCase } from "@/lib/utils";

const FILTERS = ["all", "pending", "approved", "denied"] as const;
type Filter = (typeof FILTERS)[number];

function bucket(c: Consent): Exclude<Filter, "all"> {
  const s = c.status.toLowerCase();
  if (s.includes("pend")) return "pending";
  if (["approved", "active", "granted"].includes(s)) return "approved";
  return "denied";
}

export default function DoctorHistoryPage() {
  const { data, loading, error, reload } = useApi<Consent[]>(() => consentsApi.history(), []);
  const [filter, setFilter] = useState<Filter>("all");
  const list = data ?? [];
  const counts = useMemo(
    () => ({
      all: list.length,
      pending: list.filter((c) => bucket(c) === "pending").length,
      approved: list.filter((c) => bucket(c) === "approved").length,
      denied: list.filter((c) => bucket(c) === "denied").length,
    }),
    [list]
  );
  const filtered = filter === "all" ? list : list.filter((c) => bucket(c) === filter);

  return (
    <div>
      <PageHeader
        title="Access History"
        description="Every access request you sent and the patient's decision. Approved consents can be revoked by the patient at any time."
      />

      {error ? (
        <div className="mb-5">
          <ErrorState message={error} onRetry={reload} />
        </div>
      ) : null}

      <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Filter history">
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
        <div className="space-y-2.5">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[84px] w-full rounded-2xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface-card p-6">
          <EmptyState
            icon={<History className="h-5 w-5" />}
            title={list.length === 0 ? "No access history yet" : "No requests in this view"}
            description={
              list.length === 0
                ? "Send an access request from Patient Requests. Its status will appear here."
                : "Choose another filter to view your other requests."
            }
          />
        </div>
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="hidden grid-cols-[1.2fr_0.9fr_1fr_0.9fr] gap-4 border-b border-line/[0.07] px-5 py-3 text-[11px] font-medium uppercase tracking-[0.12em] text-muted md:grid">
            <span>Claim and purpose</span>
            <span>Patient</span>
            <span>Expiry</span>
            <span className="text-right">Status</span>
          </div>
          <ul className="divide-y divide-line/[0.05]">
            {filtered.map((c) => (
              <li key={c.id} className="grid gap-2.5 px-5 py-4 md:grid-cols-[1.2fr_0.9fr_1fr_0.9fr] md:items-center md:gap-4">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line/[0.08] bg-line/[0.03] text-cyan">
                    <Hospital className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-fg">
                      {titleCase(c.claim || c.scope || c.requested_information || "Health claim")}
                    </p>
                    <p className="mt-0.5 text-xs text-sub">{c.purpose || "No purpose recorded"}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 pl-11 text-xs text-sub md:pl-0">
                  <UserRound className="h-3.5 w-3.5 shrink-0 text-muted" />
                  <span className="truncate">{c.patient_name || c.patient_id || "—"}</span>
                </div>
                <div className="flex items-start gap-1.5 pl-11 text-xs text-muted md:pl-0">
                  <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <div>
                    <p>{c.expires_at ? formatDateTime(c.expires_at) : "No expiry"}</p>
                    <p className="mt-0.5 text-[11px]">Sent {formatDateTime(c.created_at)}</p>
                  </div>
                </div>
                <div className="pl-11 md:flex md:justify-end md:pl-0">
                  <StatusBadge status={c.status} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
