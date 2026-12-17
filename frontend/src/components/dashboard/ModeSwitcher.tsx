"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Columns2, Cpu, FlaskConical, ServerOff, ShieldCheck, Stethoscope } from "lucide-react";
import { useApi } from "@/lib/useApi";
import { systemApi } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

export type AppMode = "patient" | "doctor" | "demo";

const MODES: { key: AppMode; label: string; shortLabel: string; icon: typeof FlaskConical; role?: "patient" | "doctor" }[] = [
  { key: "patient", label: "Patient Locker", shortLabel: "Patient", icon: FlaskConical, role: "patient" },
  { key: "doctor", label: "Doctor Verifier", shortLabel: "Doctor", icon: Stethoscope, role: "doctor" },
  { key: "demo", label: "Split-Screen Demo", shortLabel: "Demo", icon: Columns2 },
];

/** Mode switcher that sits inside the existing sidebar or top bar. */
export function ModeSwitcher({ current, className }: { current: AppMode; className?: string }) {
  const { user } = useAuth();

  function hrefFor(mode: (typeof MODES)[number]) {
    if (!mode.role) return "/demo";
    if (user && user.role !== mode.role) {
      // The portal needs an account with that role. Go to sign-in with a return path.
      return `/login?next=${encodeURIComponent(mode.key === "doctor" ? "/doctor" : "/patient")}`;
    }
    return mode.key === "doctor" ? "/doctor" : "/patient";
  }

  return (
    <div
      role="tablist"
      aria-label="Application mode"
      className={cn("grid grid-cols-3 gap-0.5 rounded-xl border border-line/[0.08] bg-line/[0.03] p-0.5", className)}
    >
      {MODES.map((m) => {
        const Icon = m.icon;
        const active = current === m.key;
        const needsOtherRole = !!m.role && !!user && user.role !== m.role;
        return (
          <Link
            key={m.key}
            href={hrefFor(m)}
            role="tab"
            aria-selected={active}
            title={needsOtherRole ? `Sign in as a ${m.role} to open this portal` : m.label}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11.5px] font-medium transition",
              active ? "bg-mint/10 text-mint shadow-[inset_0_0_0_1px_rgba(98,230,196,0.25)]" : "text-sub hover:bg-line/[0.05] hover:text-fg"
            )}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">{m.shortLabel}</span>
            <span className="sm:hidden">{m.shortLabel}</span>
          </Link>
        );
      })}
    </div>
  );
}

/** Live backend and Groth16 engine status. Polls GET /health; never assumes it is up. */
export function HealthPill({ compact = false }: { compact?: boolean }) {
  const { data, loading, reload } = useApi(() => systemApi.health(), []);

  useEffect(() => {
    const id = window.setInterval(reload, 20000);
    return () => window.clearInterval(id);
  }, [reload]);

  const online = data?.reachable === true;
  const engine = data?.groth16Ready;

  const engineLabel = engine === true ? "Groth16 ready" : engine === false ? "Groth16 not ready" : "Groth16 unknown";
  const engineTone =
    engine === true
      ? "border-mint/25 bg-mint/[0.08] text-mint"
      : engine === false
        ? "border-amber-300/25 bg-amber-300/[0.07] text-amber-200"
        : "border-line/[0.1] bg-line/[0.03] text-sub";

  if (compact) {
    return (
      <span
        className="inline-flex items-center gap-2"
        title={
          loading
            ? "Checking backend"
            : `Backend ${online ? "online" : "offline"} · ${engineLabel}`
        }
      >
        <span
          className={cn(
            "h-2 w-2 rounded-full",
            loading ? "bg-muted" : online ? "bg-mint" : "bg-red-400"
          )}
          aria-hidden
        />
        <span className="sr-only">
          {loading ? "Checking backend" : `Backend ${online ? "online" : "offline"} · ${engineLabel}`}
        </span>
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="status" aria-live="polite">
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
          loading
            ? "border-line/[0.1] bg-line/[0.03] text-sub"
            : online
              ? "border-mint/25 bg-mint/[0.08] text-mint"
              : "border-red-400/25 bg-red-400/[0.07] text-red-300"
        )}
        title="Backend connection status from GET /health"
      >
        {online ? <ShieldCheck className="h-3 w-3" /> : <ServerOff className="h-3 w-3" />}
        {loading ? "Checking backend…" : online ? "Backend online" : "Backend offline"}
      </span>
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
          engineTone
        )}
        title="Groth16 proving engine readiness reported by GET /health"
      >
        <Cpu className="h-3 w-3" />
        {loading ? "Groth16…" : engineLabel}
      </span>
    </div>
  );
}
