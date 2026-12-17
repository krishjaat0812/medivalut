"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, LockKeyhole, ShieldCheck, Sparkles } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { VaultVisual } from "@/components/vault/VaultVisual";

const ease = [0.22, 1, 0.36, 1] as const;

export function Hero() {
  const reduce = useReducedMotion();
  const rise = (delay: number) => ({
    initial: reduce ? { opacity: 0 } : { opacity: 0, y: 24 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.8, delay, ease },
  });

  return (
    <section className="relative overflow-hidden pt-28 sm:pt-36">
      <div className="pointer-events-none absolute inset-0 grid-bg [mask-image:radial-gradient(ellipse_70%_60%_at_50%_35%,black,transparent)]" />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[560px] w-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(98,230,196,0.14),transparent_65%)]" />
      <div className="pointer-events-none absolute right-[-10%] top-24 h-[420px] w-[420px] rounded-full bg-cyan/10 blur-[120px]" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-20 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-6 lg:pb-28">
        <div className="max-w-xl">
          <motion.div {...rise(0.05)} className="inline-flex items-center gap-2 rounded-full border border-mint/20 bg-mint/[0.06] px-3 py-1 text-xs font-medium text-mint">
            <Sparkles className="h-3.5 w-3.5" />
            Patient-owned health records, verified in private
          </motion.div>

          <motion.h1
            {...rise(0.14)}
            className="mt-6 font-display text-[2.7rem] font-bold leading-[1.04] tracking-[-0.035em] text-fg sm:text-6xl lg:text-[4.25rem]"
          >
            Your Health.
            <br />
            Your Data.
            <br />
            <span className="text-gradient">Your Control.</span>
          </motion.h1>

          <motion.p {...rise(0.24)} className="mt-6 max-w-md text-[17px] leading-relaxed text-sub">
            Share only what matters. Prove what is necessary. Keep your health history private.
          </motion.p>

          <motion.div {...rise(0.34)} className="mt-8 flex flex-col gap-3 sm:flex-row">
            <ButtonLink href="/register" size="lg" className="group">
              Explore MediVault
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </ButtonLink>
            <ButtonLink href="#how-it-works" size="lg" variant="secondary">
              How Zero-Knowledge Works
            </ButtonLink>
          </motion.div>

          <motion.div {...rise(0.46)} className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <LockKeyhole className="h-3.5 w-3.5 text-mint/80" />
              End-to-end encrypted records
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-mint/80" />
              Zero-knowledge verification
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-mint" />
              Consent you can revoke any time
            </span>
          </motion.div>
        </div>

        <motion.div
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.1, delay: 0.25, ease }}
          className="relative"
        >
          <VaultVisual />
        </motion.div>
      </div>
    </section>
  );
}
