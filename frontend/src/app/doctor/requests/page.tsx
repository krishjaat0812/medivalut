"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { CalendarClock, ClipboardList, Inbox, Send, ShieldCheck, Stethoscope } from "lucide-react";
import { PageHeader, StatusBadge } from "@/components/dashboard/DashboardShell";
import { Section } from "@/components/dashboard/Widgets";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { consentsApi, errorMessage, policyApi } from "@/lib/api";
import type { PolicyResult } from "@/lib/types";
import type { Consent } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { formatDateTime, titleCase } from "@/lib/utils";

const CLAIMS = [
  { value: "hba1c", label: "HbA1c level" },
  { value: "blood_pressure", label: "Blood pressure" },
  { value: "cholesterol", label: "LDL cholesterol" },
  { value: "blood_group", label: "Blood group" },
  { value: "medication_list", label: "Current medication list" },
  { value: "allergy_record", label: "Allergy record" },
  { value: "vaccination_status", label: "Vaccination status" },
];

export default function DoctorRequestsPage() {
  const { toast } = useToast();
  const { data, loading, error, reload, setData } = useApi<Consent[]>(() => consentsApi.history(), []);
  const [patientId, setPatientId] = useState("");
  const [claim, setClaim] = useState(CLAIMS[0].value);
  const [purpose, setPurpose] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState<{ patientId?: string; purpose?: string; expiresAt?: string }>({});
  const [checking, setChecking] = useState(false);
  const [policy, setPolicy] = useState<PolicyResult | null>(null);
  const [policyError, setPolicyError] = useState<string | null>(null);

  async function checkPolicy() {
    setChecking(true);
    setPolicy(null);
    setPolicyError(null);
    try {
      setPolicy(
        await policyApi.evaluate({
          patient_id: patientId.trim() || undefined,
          claim,
          purpose: purpose.trim() || undefined,
        })
      );
    } catch (err) {
      setPolicyError(errorMessage(err));
    } finally {
      setChecking(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next: { patientId?: string; purpose?: string; expiresAt?: string } = {};
    if (!patientId.trim()) next.patientId = "Enter the patient's account ID.";
    if (purpose.trim().length < 5) next.purpose = "State why you need this claim (at least 5 characters).";
    if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) next.expiresAt = "Expiry must be in the future.";
    setFormErrors(next);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    try {
      const created = await consentsApi.request({
        patient_id: patientId.trim(),
        claim,
        purpose: purpose.trim(),
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : undefined,
      });
      setData((prev) => [created, ...(prev ?? [])]);
      toast({
        kind: "success",
        title: "Request sent",
        description: "The patient will see the exact claim, purpose and expiry before deciding.",
      });
      setPatientId("");
      setPurpose("");
      setExpiresAt("");
    } catch (err) {
      toast({ kind: "error", title: "Could not send request", description: errorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  }

  const list = data ?? [];

  return (
    <div>
      <PageHeader
        title="Patient Requests"
        description="Ask a patient for one specific claim. You see only what they approve, never the full record."
      />

      <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
        <form onSubmit={onSubmit} className="surface-card h-fit p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-mint/20 bg-mint/[0.07] text-mint">
              <Send className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-fg">Request patient access</p>
              <p className="text-xs text-muted">Posts to /consents/request</p>
            </div>
          </div>

          <div className="space-y-4">
            <Input
              label="Patient account ID"
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              placeholder="Patient ID from the patient"
              error={formErrors.patientId}
              icon={<Stethoscope className="h-4 w-4" />}
            />
            <Select label="Claim needed" value={claim} onChange={(e) => setClaim(e.target.value)}>
              {CLAIMS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
            <Textarea
              label="Clinical purpose"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g. Confirm diabetes control before prescribing medication"
              error={formErrors.purpose}
            />
            <div>
              <label htmlFor="doc-expiry" className="mb-1.5 block text-[13px] font-medium text-sub">
                Access expires
              </label>
              <input
                id="doc-expiry"
                type="datetime-local"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="field"
              />
              {formErrors.expiresAt ? (
                <p role="alert" className="mt-1.5 text-xs text-red-300">
                  {formErrors.expiresAt}
                </p>
              ) : (
                <p className="mt-1.5 text-xs text-muted">Access ends automatically at this time.</p>
              )}
            </div>
          </div>

          <Button type="submit" className="mt-5 w-full" loading={submitting}>
            <Send className="h-4 w-4" />
            {submitting ? "Sending request…" : "Send access request"}
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-2 w-full"
            loading={checking}
            onClick={checkPolicy}
          >
            Check policy first
          </Button>
          {policy ? (
            <p
              role="status"
              className={`mt-2 rounded-lg border px-3 py-2 text-[11.5px] leading-relaxed ${
                policy.allowed
                  ? "border-mint/25 bg-mint/[0.06] text-mint"
                  : "border-amber-300/25 bg-amber-300/[0.06] text-amber-200"
              }`}
            >
              Policy check: {policy.allowed ? "request is allowed" : "request is not allowed"}
              {policy.reasons?.length ? ` — ${policy.reasons.join("; ")}` : ""}
            </p>
          ) : null}
          {policyError ? (
            <p role="alert" className="mt-2 rounded-lg border border-amber-300/25 bg-amber-300/[0.05] px-3 py-2 text-[11.5px] text-amber-200">
              {policyError}
            </p>
          ) : null}

          <div className="mt-4 flex items-start gap-2 rounded-xl border border-line/[0.08] bg-line/[0.02] p-3 text-[11.5px] leading-relaxed text-sub">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint" />
            The patient sees the exact claim, purpose and expiry. Without approval, no private values or records are
            shown.
          </div>
        </form>

        <Section
          title="My requests"
          description="Pending and past access requests, with the current status."
        >
          {error ? (
            <ErrorState message={error} onRetry={reload} />
          ) : loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : list.length === 0 ? (
            <EmptyState
              icon={<Inbox className="h-5 w-5" />}
              title="No requests sent yet"
              description="Use the form to ask a patient for a specific claim. The request will appear here with its status."
            />
          ) : (
            <ul className="space-y-2.5">
              {list.map((c) => (
                <motion.li
                  key={c.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-xl border border-line/[0.08] bg-line/[0.02] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-fg">
                        {titleCase(c.claim || c.scope || c.requested_information || "Health claim")}
                      </p>
                      <p className="mt-1 flex items-start gap-1.5 text-xs text-sub">
                        <ClipboardList className="mt-0.5 h-3 w-3 shrink-0 text-muted" />
                        {c.purpose || "No purpose recorded"}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="h-3 w-3" />
                          {c.expires_at ? `Expires ${formatDateTime(c.expires_at)}` : "No expiry"}
                        </span>
                        <span>Sent {formatDateTime(c.created_at)}</span>
                        {c.patient_name ? <span>· Patient {c.patient_name}</span> : null}
                      </p>
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                </motion.li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
