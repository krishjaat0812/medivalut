"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/Primitives";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  loading,
  tone = "mint",
  delay = 0,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: LucideIcon;
  loading?: boolean;
  tone?: "mint" | "cyan" | "amber" | "violet";
  delay?: number;
}) {
  const reduce = useReducedMotion();
  const toneClass: Record<string, string> = {
    mint: "border-mint/20 bg-mint/[0.08] text-mint",
    cyan: "border-cyan/20 bg-cyan/[0.08] text-cyan",
    amber: "border-amber-300/20 bg-amber-300/[0.08] text-amber-200",
    violet: "border-violet-400/20 bg-violet-400/[0.08] text-violet-300",
  };
  return (
    <motion.div
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
      className="surface-card p-5 transition hover:border-line/[0.14]"
    >
      <div className="flex items-start justify-between">
        <p className="text-[12.5px] font-medium text-sub">{label}</p>
        <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg border", toneClass[tone])}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-8 w-16" />
      ) : (
        <p className="mt-2 font-display text-[28px] font-bold leading-none tracking-tight text-fg">{value}</p>
      )}
      {hint ? <p className="mt-2 text-[11.5px] text-muted">{hint}</p> : null}
    </motion.div>
  );
}

export function Section({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("surface-card p-5 sm:p-6", className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-[15px] font-semibold tracking-tight text-fg">{title}</h3>
          {description ? <p className="mt-0.5 text-xs text-sub">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
