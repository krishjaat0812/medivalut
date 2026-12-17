"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarClock,
  Check,
  ClipboardList,
  Inbox,
  ShieldQuestion,
  Stethoscope,
  X,
} from "lucide-react";
import { PageHeader, StatusBadge } from "@/components/dashboard/DashboardShell";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { consentsApi, errorMessage } from "@/lib/api";
import { emitDemoEvent } from "@/lib/demoBus";
import type { Consent } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { formatDate, formatDateTime, titleCase } from "@/lib/utils";

export default function PatientRequestsPage() {
  const { toast } = useToast();
  const { data, loading, error, reload, setData } = useApi<Consent[]>(() => consentsApi.pending(), []);
  const [action, setAction] = useState<{ consent: Consent; kind: "approve" | "deny" } | null>(null);
  const [working, setWorking] = useState(false);

  async function confirm() {
    if (!action) return;
    const { consent, kind } = action;
    setWorking(true);
    try {
      if (kind === "approve") {
        await consentsApi.approve(consent.id);
        emitDemoEvent("consent-approved", { consent_id: consent.id, claim: consent.claim ?? null });
        toast({
          kind: "success",
          title: "Access approved",
          description: `${consent.doctor_name || "The doctor"} can now access only the approved claim.`,
        });
      } else {
        await consentsApi.deny(consent.id);
        emitDemoEvent("consent-denied", { consent_id: consent.id, claim: consent.claim ?? null });
        toast({ kind: "info", title: "Request denied", description: "No data was shared." });
      }
      setData((prev) => (prev ?? []).filter((c) => c.id !== consent.id));
      setAction(null);
    } catch (err) {
      toast({
        kind: "error",
        title: kind === "approve" ? "Could not approve request" : "Could not deny request",
        description: errorMessage(err),
      });
    } finally {
      setWorking(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Access Requests"
        description="Doctors asking for your data. Read every detail before you approve. You can deny any request."
      />

      {error ? (
        <div className="mb-5">
          <ErrorState message={error} onRetry={reload} />
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-64 w-full rounded-2xl" />
          ))}
        </div>
      ) : (data?.length ?? 0) === 0 ? (
        <div className="surface-card p-6">
          <EmptyState
            icon={<Inbox className="h-5 w-5" />}
            title="No pending requests"
            description="When a doctor requests access to a specific claim, it will appear here with the purpose, requested information and expiry date."
          />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <AnimatePresence initial={false}>
            {data!.map((c) => (
              <motion.article
                key={c.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={{ duration: 0.28 }}
                className="surface-card flex flex-col p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan/20 bg-cyan/[0.07] text-cyan">
                      <Stethoscope className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-fg">{c.doctor_name || "Doctor request"}</p>
                      <p className="mt-0.5 text-xs text-muted">wants access to your vault</p>
                    </div>
                  </div>
                  <StatusBadge status={c.status} />
                </div>

                <div className="mt-4 rounded-xl border border-mint/20 bg-mint/[0.04] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-mint">
                    Exactly what is requested
                  </p>
                  <p className="mt-1.5 text-sm font-medium text-fg">
                    {titleCase(c.claim || c.scope || c.requested_information || "A specific health claim")}
                  </p>
                  {c.requested_information && (c.requested_information !== c.claim) ? (
                    <p className="mt-1 text-xs text-sub">{c.requested_information}</p>
                  ) : null}
                  {c.record_title ? (
                    <p className="mt-1 text-xs text-sub">
                      Record: <span className="text-fg">{c.record_title}</span>
                    </p>
                  ) : null}
                  <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                    Your full records and any other values are not disclosed. Only the claim above, or a
                    zero-knowledge proof of it, is shared.
                  </p>
                </div>

                <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
                  <div className="flex items-start gap-2">
                    <ClipboardList className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                    <div>
                      <dt className="text-muted">Purpose</dt>
                      <dd className="mt-0.5 text-fg">{c.purpose || "Not stated"}</dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                    <div>
                      <dt className="text-muted">Access expires</dt>
                      <dd className="mt-0.5 text-fg">
                        {c.expires_at ? formatDateTime(c.expires_at) : "Not stated"}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <ShieldQuestion className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                    <div>
                      <dt className="text-muted">Requested on</dt>
                      <dd className="mt-0.5 text-fg">{formatDate(c.created_at)}</dd>
                    </div>
                  </div>
                </dl>

                <div className="mt-5 flex items-center gap-2 border-t border-line/[0.07] pt-4">
                  <Button className="flex-1" onClick={() => setAction({ consent: c, kind: "approve" })}>
                    <Check className="h-4 w-4" />
                    Approve request
                  </Button>
                  <Button
                    variant="danger"
                    className="flex-1"
                    onClick={() => setAction({ consent: c, kind: "deny" })}
                  >
                    <X className="h-4 w-4" />
                    Deny
                  </Button>
                </div>
              </motion.article>
            ))}
          </AnimatePresence>
        </div>
      )}

      <Modal
        open={!!action}
        onClose={() => (working ? null : setAction(null))}
        title={action?.kind === "approve" ? "Approve this access request?" : "Deny this access request?"}
        description={
          action?.kind === "approve"
            ? "You are giving limited, revocable access for this claim only."
            : "No data will be shared. The doctor will see that the request was denied."
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setAction(null)} disabled={working}>
              Cancel
            </Button>
            {action?.kind === "approve" ? (
              <Button onClick={confirm} loading={working}>
                <Check className="h-4 w-4" /> Approve access
              </Button>
            ) : (
              <Button variant="dangerSolid" onClick={confirm} loading={working}>
                <X className="h-4 w-4" /> Deny request
              </Button>
            )}
          </>
        }
      >
        {action ? (
          <div className="space-y-3 text-sm">
            <div className="rounded-xl border border-line/[0.08] bg-line/[0.02] p-4">
              <p className="text-xs text-muted">Doctor</p>
              <p className="mt-0.5 font-medium text-fg">{action.consent.doctor_name || "Doctor"}</p>
              <p className="mt-3 text-xs text-muted">Claim requested</p>
              <p className="mt-0.5 font-medium text-fg">
                {titleCase(action.consent.claim || action.consent.scope || action.consent.requested_information || "Health claim")}
              </p>
              <p className="mt-3 text-xs text-muted">Purpose</p>
              <p className="mt-0.5 text-fg">{action.consent.purpose || "Not stated"}</p>
              <p className="mt-3 text-xs text-muted">Expires</p>
              <p className="mt-0.5 text-fg">
                {action.consent.expires_at ? formatDateTime(action.consent.expires_at) : "Not stated"}
              </p>
            </div>
            <p className="text-xs leading-relaxed text-sub">
              {action.kind === "approve"
                ? "You can revoke this consent at any time from My Consents. Access ends at the expiry time even if you do not revoke it."
                : "Denying does not notify the doctor of a reason. The request closes."}
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
