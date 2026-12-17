"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, LockKeyhole, ShieldCheck, EyeOff } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0 grid-bg [mask-image:radial-gradient(ellipse_60%_55%_at_50%_30%,black,transparent)]" />
      <div className="pointer-events-none absolute left-1/2 top-[-220px] h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(98,230,196,0.16),transparent_65%)]" />

      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col px-5 sm:px-8">
        <header className="flex h-16 items-center justify-between">
          <Logo />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-medium text-sub transition hover:text-fg"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to home
            </Link>
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center py-10">
          <div className="grid w-full gap-10 lg:grid-cols-[1fr_1fr] lg:items-center">
            {/* Left: brand side (desktop) */}
            <motion.div
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="hidden lg:block"
            >
              <p className="eyebrow">MediVault ZK</p>
              <h1 className="mt-4 max-w-md font-display text-4xl font-bold leading-[1.08] tracking-[-0.03em] text-fg">
                Your health records stay yours. <span className="text-gradient">Always.</span>
              </h1>
              <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-sub">
                Sign in to manage records, approve access requests claim by claim, and verify proofs
                without exposing private values.
              </p>
              <ul className="mt-8 space-y-4">
                {[
                  { icon: LockKeyhole, title: "Encrypted vault", body: "Records secured before they reach storage." },
                  { icon: ShieldCheck, title: "Proof, not disclosure", body: "Doctors verify claims, not full reports." },
                  { icon: EyeOff, title: "Revoke any time", body: "Withdraw consent and close access instantly." },
                ].map(({ icon: Icon, title: t, body }) => (
                  <li key={t} className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line/[0.09] bg-line/[0.03] text-mint">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-medium text-fg">{t}</p>
                      <p className="text-xs text-muted">{body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </motion.div>

            {/* Right: form card */}
            <motion.div
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto w-full max-w-[430px]"
            >
              <div className="surface-card relative overflow-hidden bg-surface/85 p-6 sm:p-7">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-mint/50 to-transparent" />
                <h2 className="font-display text-2xl font-bold tracking-tight text-fg">{title}</h2>
                <p className="mt-1.5 text-sm text-sub">{subtitle}</p>
                <div className="mt-6">{children}</div>
                <div className="mt-6 border-t border-line/[0.07] pt-5 text-center text-[13px] text-sub">{footer}</div>
              </div>
            </motion.div>
          </div>
        </main>

        <footer className="pb-6 text-center text-[11px] text-muted">
          Secured with JWT sessions. No secret keys are stored in this app.
        </footer>
      </div>
    </div>
  );
}
