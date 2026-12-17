"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LogOut, Menu, X } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { HealthPill, ModeSwitcher } from "@/components/dashboard/ModeSwitcher";
import { useAuth } from "@/lib/auth";
import type { Role } from "@/lib/types";
import { cn, initials } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

export function DashboardShell({
  role,
  nav,
  roleLabel,
  children,
}: {
  role: Role;
  nav: NavItem[];
  roleLabel: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, ready, logout } = useAuth();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      router.replace("/login");
    } else if (user.role !== role) {
      router.replace(user.role === "doctor" ? "/doctor" : "/patient");
    }
  }, [ready, user, role, router]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const activeItem = nav.find((n) => pathname === n.href) ?? nav.find((n) => pathname.startsWith(n.href + "/"));

  if (!ready || !user || user.role !== role) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ink">
        <div className="flex flex-col items-center gap-3">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-line/[0.12] border-t-mint" />
          <p className="text-xs text-muted">{ready ? "Redirecting…" : "Opening your vault…"}</p>
        </div>
      </div>
    );
  }

  function handleLogout() {
    logout();
    router.replace("/login");
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5">
        <Logo href={role === "doctor" ? "/doctor" : "/patient"} />
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-lg p-1.5 text-muted hover:text-fg lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-4 pt-2">
        <div className="rounded-xl border border-line/[0.07] bg-line/[0.025] px-3.5 py-2.5">
          <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted">{roleLabel}</p>
          <p className="mt-0.5 truncate text-[13px] font-medium text-fg">{user.name}</p>
        </div>
        <div className="mt-3">
          <p className="mb-1.5 px-0.5 text-[10px] font-medium uppercase tracking-[0.16em] text-muted">Mode</p>
          <ModeSwitcher current={role === "doctor" ? "doctor" : "patient"} />
        </div>
      </div>

      <nav className="mt-5 flex-1 space-y-0.5 overflow-y-auto px-3" aria-label={`${roleLabel} navigation`}>
        {nav.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition",
                active ? "bg-mint/[0.08] text-fg" : "text-sub hover:bg-line/[0.04] hover:text-fg"
              )}
            >
              {active ? (
                <motion.span
                  layoutId="sidebar-active"
                  className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-mint"
                />
              ) : null}
              <Icon className={cn("h-4 w-4 shrink-0", active ? "text-mint" : "text-muted group-hover:text-sub")} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-line/[0.06] p-3">
        <div className="flex items-center gap-3 rounded-xl px-2 py-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-mint/25 bg-mint/10 text-xs font-semibold text-mint">
            {initials(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-fg">{user.name}</p>
            <p className="truncate text-[11px] text-muted">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            title="Sign out"
            className="rounded-lg p-2 text-muted transition hover:bg-line/[0.06] hover:text-fg"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-ink">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_60%_100%_at_50%_0%,rgba(98,230,196,0.06),transparent)]" />

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[248px] border-r border-line/[0.06] bg-surface/40 backdrop-blur-xl lg:block">
        {sidebar}
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {open ? (
          <motion.div
            className="fixed inset-0 z-50 lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div className="absolute inset-0 bg-[#03060d]/70 backdrop-blur-sm" onClick={() => setOpen(false)} />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="relative h-full w-[270px] border-r border-line/[0.08] bg-surface"
            >
              {sidebar}
            </motion.aside>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="relative lg:pl-[248px]">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line/[0.06] bg-ink/75 px-4 backdrop-blur-xl sm:px-7">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Open navigation"
              className="rounded-xl border border-line/[0.1] p-2 text-sub transition hover:text-fg lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="font-display text-[15px] font-semibold tracking-tight text-fg">
              {activeItem?.label ?? roleLabel}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <div className="mr-1 hidden lg:block">
              <HealthPill />
            </div>
            <div className="mr-1 lg:hidden">
              <HealthPill compact />
            </div>
            <ThemeToggle />
            <span className="hidden items-center gap-2 rounded-full border border-line/[0.08] bg-line/[0.03] py-1 pl-1 pr-3 text-xs text-sub sm:inline-flex">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-mint/15 text-[10px] font-semibold text-mint">
                {initials(user.name)}
              </span>
              <span className="max-w-[140px] truncate">{user.name}</span>
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 py-7 sm:px-7 sm:py-9">{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-[-0.025em] text-fg sm:text-[28px]">{title}</h2>
        {description ? <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-sub">{description}</p> : null}
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  );
}

export function StatusBadge({ status }: { status?: string }) {
  const s = (status || "").toLowerCase();
  const tone =
    ["approved", "active", "verified", "granted", "success"].includes(s) || s.includes("approv")
      ? "border-mint/25 bg-mint/10 text-mint"
      : ["pending", "requested", "awaiting"].includes(s) || s.includes("pend")
        ? "border-amber-300/25 bg-amber-300/10 text-amber-200"
        : ["denied", "revoked", "rejected", "expired", "failed"].includes(s) || s.includes("den") || s.includes("revok")
          ? "border-red-400/25 bg-red-400/10 text-red-300"
          : "border-line/[0.1] bg-line/[0.04] text-sub";
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize", tone)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {(status || "unknown").replace(/_/g, " ")}
    </span>
  );
}
