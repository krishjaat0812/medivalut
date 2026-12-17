"use client";

import { useAuth } from "@/lib/auth";
import { PageHeader } from "@/components/dashboard/DashboardShell";
import { BadgeCheck, Mail, ShieldCheck, Stethoscope, UserRound } from "lucide-react";
import { initials } from "@/lib/utils";

export default function DoctorProfilePage() {
  const { user, refresh } = useAuth();

  return (
    <div>
      <PageHeader
        title="Profile"
        description="Your doctor account as registered with the MediVault backend."
        action={
          <button
            type="button"
            onClick={() => refresh()}
            className="inline-flex h-9 items-center rounded-xl border border-line/[0.12] px-3.5 text-xs font-medium text-fg transition hover:bg-line/[0.06]"
          >
            Refresh from server
          </button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="surface-card p-5 sm:p-6">
          <div className="flex items-center gap-4 border-b border-line/[0.07] pb-5">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-mint/25 bg-mint/10 font-display text-lg font-semibold text-mint">
              {initials(user?.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-semibold text-fg">{user?.name || "Doctor"}</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-sub">
                <Stethoscope className="h-3.5 w-3.5 text-cyan" />
                Doctor account
              </p>
            </div>
          </div>

          <dl className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-line/[0.08] bg-line/[0.02] p-4">
              <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
                <Mail className="h-3 w-3" /> Email
              </dt>
              <dd className="mt-1.5 break-all text-sm text-fg">{user?.email || "—"}</dd>
            </div>
            <div className="rounded-xl border border-line/[0.08] bg-line/[0.02] p-4">
              <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
                <UserRound className="h-3 w-3" /> Account ID
              </dt>
              <dd className="mt-1.5 break-all font-mono text-xs text-sub">{user?.id || "—"}</dd>
            </div>
            <div className="rounded-xl border border-line/[0.08] bg-line/[0.02] p-4">
              <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
                <BadgeCheck className="h-3 w-3" /> Role
              </dt>
              <dd className="mt-1.5 text-sm capitalize text-fg">{user?.role || "doctor"}</dd>
            </div>
            <div className="rounded-xl border border-line/[0.08] bg-line/[0.02] p-4">
              <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
                <ShieldCheck className="h-3 w-3" /> Session
              </dt>
              <dd className="mt-1.5 text-sm text-fg">JWT protected</dd>
            </div>
          </dl>

          <p className="mt-5 text-xs leading-relaxed text-muted">
            Profile fields are read from <code className="font-mono text-sub">GET /auth/me</code>. Contact the
            MediVault administrator if your name or email needs to change.
          </p>
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-line/[0.08] bg-line/[0.02] p-5 text-xs leading-relaxed text-sub">
            <p className="font-medium text-fg">Your access rules</p>
            <ul className="mt-2 space-y-2">
              <li>• You can request one specific claim at a time.</li>
              <li>• Nothing is visible until the patient approves the request.</li>
              <li>• Proofs confirm a claim without revealing the private value.</li>
              <li>• The patient can revoke approved access at any time.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
