"use client";

import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  BookLock,
  Check,
  ClipboardCheck,
  Clock,
  DatabaseZap,
  EyeOff,
  FileLock2,
  FileText,
  KeyRound,
  LockKeyhole,
  ScanFace,
  ShieldCheck,
  ShieldOff,
  UserCheck,
  X,
} from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Primitives";
import { ZkDemo } from "./ZkDemo";

/* ------------------------------- Section B ------------------------------- */

export function ProblemSection() {
  const leaked = [
    { label: "Lab result you agreed to share", ok: true },
    { label: "HbA1c value", ok: true },
    { label: "Mental health note", ok: false },
    { label: "Family history", ok: false },
    { label: "Prescription list", ok: false },
    { label: "Home address", ok: false },
  ];

  return (
    <section id="platform" className="relative mx-auto max-w-7xl scroll-mt-24 px-5 py-24 sm:px-8 sm:py-32">
      <div className="grid gap-12 lg:grid-cols-[1fr_0.95fr] lg:items-center">
        <Reveal>
          <p className="eyebrow">The problem</p>
          <h2 className="mt-4 max-w-lg font-display text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-fg sm:text-[2.6rem]">
            Your health history should belong to you.
          </h2>
          <p className="mt-5 max-w-lg text-[15.5px] leading-relaxed text-sub">
            Today, proving one simple fact often means handing over a whole medical report. A
            pre-employment check needs one value. A specialist needs one trend. But the PDF you send
            carries everything else with it.
          </p>
          <p className="mt-4 max-w-lg text-[15.5px] leading-relaxed text-sub">
            MediVault ZK flips that. Your records stay encrypted in your vault. When someone needs
            evidence, you approve the exact claim — and a zero-knowledge proof confirms it without
            revealing the rest.
          </p>
          <div className="mt-8 flex flex-wrap gap-6">
            <div>
              <p className="font-display text-3xl font-bold text-fg">1</p>
              <p className="mt-1 text-xs text-muted">value is all a verifier needs</p>
            </div>
            <div className="w-px bg-line/[0.08]" />
            <div>
              <p className="font-display text-3xl font-bold text-fg">0</p>
              <p className="mt-1 text-xs text-muted">unrelated details exposed</p>
            </div>
            <div className="w-px bg-line/[0.08]" />
            <div>
              <p className="font-display text-3xl font-bold text-fg">100%</p>
              <p className="mt-1 text-xs text-muted">consent under your control</p>
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.1}>
          <div className="relative">
            <div className="surface-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-line/[0.07] px-5 py-3.5">
                <div className="flex items-center gap-2 text-xs font-medium text-sub">
                  <FileText className="h-3.5 w-3.5 text-cyan" />
                  Full_Medical_Report.pdf
                </div>
                <span className="rounded-full border border-red-400/25 bg-red-400/10 px-2.5 py-0.5 text-[11px] font-medium text-red-300">
                  overshared
                </span>
              </div>
              <ul className="divide-y divide-line/[0.05]">
                {leaked.map((row, i) => (
                  <motion.li
                    key={row.label}
                    initial={{ opacity: 0, x: -8 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: 0.15 + i * 0.07, duration: 0.4 }}
                    className="flex items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <span className={`text-[13px] ${row.ok ? "text-fg" : "text-sub"}`}>{row.label}</span>
                    {row.ok ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-mint">
                        <Check className="h-3.5 w-3.5" /> needed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md bg-red-400/[0.08] px-2 py-0.5 text-[11px] font-medium text-red-300">
                        <X className="h-3 w-3" /> exposed
                      </span>
                    )}
                  </motion.li>
                ))}
              </ul>
            </div>
            <div className="pointer-events-none absolute -inset-y-8 -right-8 -z-10 w-1/2 rounded-full bg-red-400/[0.07] blur-3xl" />
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------- Section C ------------------------------- */

const STEPS = [
  {
    n: "01",
    title: "Store privately",
    body: "Your reports are encrypted before storage. Only you hold the key to open them.",
    icon: LockKeyhole,
  },
  {
    n: "02",
    title: "Request access",
    body: "A doctor asks for a specific claim, with a purpose and an expiry date.",
    icon: ClipboardCheck,
  },
  {
    n: "03",
    title: "Approve selectively",
    body: "You see exactly what is requested. Approve that claim, or deny it. Revoke any time.",
    icon: UserCheck,
  },
  {
    n: "04",
    title: "Verify without revealing",
    body: "A zero-knowledge proof confirms the claim. The underlying value stays hidden.",
    icon: BadgeCheck,
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="relative scroll-mt-24 border-y border-line/[0.06] bg-surface/30 py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <Reveal className="max-w-2xl">
          <p className="eyebrow">How it works</p>
          <h2 className="mt-4 font-display text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-fg sm:text-[2.6rem]">
            Four steps from private record to trusted proof.
          </h2>
          <p className="mt-4 text-[15.5px] leading-relaxed text-sub">
            No report sharing. No blind trust. Each step is visible, logged, and reversible by you.
          </p>
        </Reveal>

        <div className="relative mt-14 grid gap-8 md:grid-cols-4 md:gap-5">
          {/* Connecting line */}
          <div className="pointer-events-none absolute left-[6%] right-[6%] top-6 hidden md:block" aria-hidden>
            <div className="h-px w-full bg-line/[0.08]" />
            <motion.div
              className="absolute left-0 top-0 h-px bg-gradient-to-r from-mint via-cyan to-mint"
              initial={{ width: "0%" }}
              whileInView={{ width: "100%" }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>

          {STEPS.map((s, i) => {
            const Icon = s.icon;
            return (
              <Reveal key={s.n} delay={0.12 * i}>
                <div className="relative">
                  <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-2xl border border-mint/25 bg-ink shadow-[0_0_28px_-10px_rgba(98,230,196,0.6)]">
                    <Icon className="h-5 w-5 text-mint" />
                    <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border border-line/[0.1] bg-surface text-[9px] font-semibold text-sub">
                      {i + 1}
                    </span>
                  </div>
                  <h3 className="mt-5 font-display text-lg font-semibold tracking-tight text-fg">{s.title}</h3>
                  <p className="mt-2 max-w-xs text-sm leading-relaxed text-sub">{s.body}</p>
                </div>
              </Reveal>
            );
          })}
        </div>

        <Reveal className="mt-12 flex items-center gap-2 text-xs text-muted">
          <Clock className="h-3.5 w-3.5" />
          Every request has an expiry. Every approval can be revoked from your dashboard.
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------- Section D ------------------------------- */

export function ZkSection() {
  return (
    <section id="zk-proof" className="relative mx-auto max-w-7xl scroll-mt-24 px-5 py-24 sm:px-8 sm:py-32">
      <div className="pointer-events-none absolute left-1/2 top-10 h-64 w-[700px] -translate-x-1/2 rounded-full bg-mint/[0.06] blur-3xl" />
      <div className="relative grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
        <Reveal>
          <p className="eyebrow">Zero-knowledge proof</p>
          <h2 className="mt-4 max-w-md font-display text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-fg sm:text-[2.6rem]">
            Prove the fact. Never show the number.
          </h2>
          <p className="mt-5 max-w-md text-[15.5px] leading-relaxed text-sub">
            A zero-knowledge proof lets you show that a statement is true without revealing the
            private value behind it. For example: an HbA1c level is above 6.5, while the actual
            result stays hidden.
          </p>
          <ul className="mt-7 space-y-3 text-sm text-sub">
            {[
              { icon: EyeOff, text: "The verifier sees only the threshold and the result." },
              { icon: ShieldCheck, text: "The proof is verified by the backend — not by your browser." },
              { icon: KeyRound, text: "Your record value never leaves the private input." },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-mint/20 bg-mint/[0.07]">
                  <Icon className="h-3.5 w-3.5 text-mint" />
                </span>
                {text}
              </li>
            ))}
          </ul>
          <div className="mt-8 rounded-xl border border-line/[0.08] bg-ink/40 p-4 font-mono text-[11px] leading-relaxed text-muted">
            <span className="text-mint">claim</span> hba1c &gt;= threshold
            <br />
            <span className="text-cyan">threshold</span> 6.5
            <br />
            <span className="text-sub">private_value</span> ••••••
            <br />
            <span className="text-mint">verify</span> → proof_verified
          </div>
        </Reveal>

        <Reveal delay={0.1}>
          <ZkDemo />
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------- Section E ------------------------------- */

const FEATURES = [
  {
    icon: UserCheck,
    title: "Patient-controlled consent",
    body: "Nothing is shared until you approve the exact claim, purpose and expiry.",
  },
  {
    icon: ScanFace,
    title: "Selective disclosure",
    body: "Share one fact from a record instead of the whole document.",
  },
  {
    icon: ShieldCheck,
    title: "Zero-knowledge verification",
    body: "Doctors confirm a claim is true without seeing the private value.",
  },
  {
    icon: FileLock2,
    title: "Encrypted storage",
    body: "Records are stored encrypted. The vault is yours, not the provider's.",
  },
  {
    icon: ShieldOff,
    title: "Consent revocation",
    body: "Withdraw access at any time. The doctor's view closes at once.",
  },
  {
    icon: BookLock,
    title: "Tamper-evident audit trail",
    body: "Every action is logged in a hash-chained record that can be verified.",
  },
];

export function Features() {
  const reduce = useReducedMotion();
  return (
    <section id="security" className="relative scroll-mt-24 border-y border-line/[0.06] bg-surface/30 py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <Reveal className="max-w-2xl">
          <p className="eyebrow">Privacy by design</p>
          <h2 className="mt-4 font-display text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-fg sm:text-[2.6rem]">
            Privacy is built into every layer.
          </h2>
        </Reveal>

        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-line/[0.08] bg-line/[0.07] sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => {
            const Icon = f.icon;
            return (
              <motion.div
                key={f.title}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.55, delay: (i % 3) * 0.07, ease: [0.22, 1, 0.36, 1] }}
                className="group relative bg-ink p-6 transition-colors hover:bg-surface sm:p-7"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-line/[0.09] bg-line/[0.03] text-mint transition group-hover:border-mint/30 group-hover:bg-mint/[0.08]">
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <h3 className="mt-5 font-display text-[16px] font-semibold tracking-tight text-fg">{f.title}</h3>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-sub">{f.body}</p>
              </motion.div>
            );
          })}
        </div>

        <Reveal className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <DatabaseZap className="h-3.5 w-3.5 text-cyan" />
            Role-based access for patients and doctors
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-mint" />
            JWT-protected API calls
          </span>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------- Section F ------------------------------- */

export function FinalCta() {
  return (
    <section id="about" className="relative mx-auto max-w-7xl scroll-mt-24 px-5 py-24 sm:px-8 sm:py-32">
      <Reveal>
        <div className="relative overflow-hidden rounded-3xl border border-mint/15 bg-gradient-to-b from-surface to-ink px-6 py-16 text-center sm:px-12 sm:py-20">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-mint/60 to-transparent" />
          <div className="pointer-events-none absolute left-1/2 top-0 h-[320px] w-[620px] -translate-x-1/2 -translate-y-1/3 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(98,230,196,0.18),transparent_65%)]" />
          <div className="pointer-events-none absolute inset-0 grid-bg [mask-image:radial-gradient(ellipse_60%_60%_at_50%_30%,black,transparent)]" />

          <div className="relative mx-auto max-w-2xl">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-mint/25 bg-mint/10 text-mint">
              <LockKeyhole className="h-5 w-5" />
            </span>
            <h2 className="mt-6 font-display text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-fg sm:text-[2.75rem]">
              Privacy isn&apos;t an option. It&apos;s your right.
            </h2>
            <p className="mx-auto mt-4 max-w-lg text-[15.5px] leading-relaxed text-sub">
              Create your private health vault in under a minute. Approve only what matters. Prove
              what is necessary.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <ButtonLink href="/register" size="lg" className="group">
                Enter Your Secure Vault
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </ButtonLink>
              <ButtonLink href="/login" size="lg" variant="secondary">
                Sign in
              </ButtonLink>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
