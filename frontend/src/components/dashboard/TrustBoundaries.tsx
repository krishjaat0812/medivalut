"use client";

import { FileCheck2, KeyRound, ShieldAlert, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/dashboard/DashboardShell";

const BOUNDARIES = [
  {
    icon: FileCheck2,
    tone: "border-cyan/20 bg-cyan/[0.07] text-cyan",
    title: "Data provenance",
    body:
      "The hospital records shown in the demo are synthetic. A production deployment needs trusted issuer signatures from authorised healthcare providers before any record counts as a verified medical document.",
  },
  {
    icon: KeyRound,
    tone: "border-mint/20 bg-mint/[0.07] text-mint",
    title: "Groth16 trusted setup",
    body:
      "This prototype uses its existing local Groth16 setup. Production needs a properly governed MPC ceremony for the proving and verification keys, or a suitable transparent proof system.",
  },
  {
    icon: ShieldCheck,
    tone: "border-mint/20 bg-mint/[0.07] text-mint",
    title: "What a zero-knowledge proof does and does not show",
    body:
      "A zero-knowledge proof shows that a mathematical statement about already-committed data is true. It does not prove that the underlying medical report is authentic, accurate, or issued by a real clinician.",
  },
];

/** Security and trust boundaries, shown inside the existing dashboard layout. */
export function TrustBoundaries() {
  return (
    <div>
      <PageHeader
        title="Security & Trust Boundaries"
        description="What this prototype protects today, and what a production deployment still needs."
      />

      <div className="grid gap-4 lg:grid-cols-3">
        {BOUNDARIES.map(({ icon: Icon, tone, title, body }) => (
          <section key={title} className="surface-card p-5 sm:p-6">
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl border ${tone}`}>
              <Icon className="h-[18px] w-[18px]" />
            </span>
            <h2 className="mt-4 font-display text-[15px] font-semibold tracking-tight text-fg">{title}</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-sub">{body}</p>
          </section>
        ))}
      </div>

      <div className="surface-card mt-5 flex items-start gap-3 p-5 sm:p-6">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/25 bg-amber-300/[0.07] text-amber-200">
          <ShieldAlert className="h-4 w-4" />
        </span>
        <div>
          <p className="text-sm font-medium text-fg">Honest demo boundary</p>
          <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-sub">
            Nothing on this frontend shows a verification pass unless the backend verifier returns it. If the backend
            is offline or an endpoint is not available, the interface reports the real error and shows no success
            state. Private values never leave the patient side except as inputs to the proof circuit.
          </p>
        </div>
      </div>
    </div>
  );
}
