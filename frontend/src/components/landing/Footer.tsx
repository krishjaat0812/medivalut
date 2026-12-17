import Link from "next/link";
import { Logo } from "@/components/ui/Logo";

export function Footer() {
  return (
    <footer className="border-t border-line/[0.06]">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-10 sm:px-8 md:flex-row md:items-center md:justify-between">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-xs leading-relaxed text-muted">
            A patient-controlled health locker. Store privately, approve selectively, and prove what
            is necessary with zero-knowledge proofs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-sub">
          <a href="#platform" className="transition hover:text-fg">
            Platform
          </a>
          <a href="#how-it-works" className="transition hover:text-fg">
            How It Works
          </a>
          <a href="#security" className="transition hover:text-fg">
            Security
          </a>
          <Link href="/login" className="transition hover:text-fg">
            Sign In
          </Link>
          <Link href="/register" className="transition hover:text-fg">
            Get Started
          </Link>
        </div>
      </div>
      <div className="border-t border-line/[0.05]">
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-5 py-5 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© {new Date().getFullYear()} MediVault ZK. Built for a privacy-first health system.</p>
          <p>Zero-knowledge proofs are verified by the MediVault backend. This UI never shows a proof it did not receive.</p>
        </div>
      </div>
    </footer>
  );
}
