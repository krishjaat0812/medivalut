"use client";

import { EyeOff, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/dashboard/DashboardShell";
import { ProofVerifier } from "@/components/doctor/ProofVerifier";
import { ZkDemo } from "@/components/landing/ZkDemo";

export default function DoctorProofsPage() {
  return (
    <div>
      <PageHeader
        title="Verified Proofs"
        description="Verify a patient's claim with zero-knowledge. You learn whether the claim holds — never the private value."
      />

      <div className="mb-5 flex items-start gap-3 rounded-2xl border border-mint/20 bg-mint/[0.05] p-4 sm:p-5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-mint/25 bg-mint/10 text-mint">
          <ShieldCheck className="h-4 w-4" />
        </span>
        <div>
          <p className="text-sm font-medium text-fg">What you receive</p>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-sub">
            Only the claim result: satisfied or not, for the public threshold. The patient&apos;s underlying value is
            hidden and is not returned by the verification endpoint. Full records stay unavailable unless the patient
            approves a specific consent.
          </p>
        </div>
      </div>

      <div className="mb-5">
        <ProofVerifier />
      </div>

      <div className="mb-4">
        <h3 className="font-display text-[15px] font-semibold tracking-tight text-fg">Quick threshold check</h3>
        <p className="mt-0.5 text-xs text-sub">The existing zero-knowledge verification check stays available.</p>
      </div>
      <ZkDemo />
    </div>
  );
}
