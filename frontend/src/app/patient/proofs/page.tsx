"use client";

import { EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/dashboard/DashboardShell";
import { ProofGenerator } from "@/components/patient/ProofGenerator";
import { ZkDemo } from "@/components/landing/ZkDemo";

export default function PatientProofsPage() {
  return (
    <div>
      <PageHeader
        title="ZK Proofs"
        description="Generate a Groth16 proof and send only the public proof to a doctor. Every result on this page comes from the backend."
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {[
          { icon: LockKeyhole, title: "Private input", body: "Your value goes only to the proof circuit and is never displayed." },
          { icon: ShieldCheck, title: "Backend verified", body: "The proof is checked by POST /zkp/verify, not by the browser." },
          { icon: EyeOff, title: "Nothing leaked", body: "The verifier learns only true or false for the claim." },
        ].map(({ icon: Icon, title, body }) => (
          <div key={title} className="surface-card p-4">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-mint/20 bg-mint/[0.07] text-mint">
              <Icon className="h-4 w-4" />
            </span>
            <p className="mt-3 text-sm font-medium text-fg">{title}</p>
            <p className="mt-1 text-xs leading-relaxed text-sub">{body}</p>
          </div>
        ))}
      </div>

      <div className="mb-5">
        <ProofGenerator />
      </div>

      <div className="mb-4">
        <h3 className="font-display text-[15px] font-semibold tracking-tight text-fg">Quick threshold check</h3>
        <p className="mt-0.5 text-xs text-sub">The existing zero-knowledge verification check stays available.</p>
      </div>
      <ZkDemo />
    </div>
  );
}
