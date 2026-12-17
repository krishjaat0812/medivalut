import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * MediVault ZK brand symbol: hexagonal vault shield, ZKP orbital arcs with
 * verification nodes, and a medical cross core. At the 18px mark size the
 * brand's micro-scale variant is used (shield + cross) so it stays crisp.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-mint/30 bg-gradient-to-br from-mint/25 to-cyan/10 text-mint shadow-[0_0_24px_-6px_rgba(98,230,196,0.55)]",
        className
      )}
      aria-hidden
    >
      <svg viewBox="0 0 100 100" fill="none" className="h-[18px] w-[18px] text-fg">
        {/* Hexagonal vault shield */}
        <path
          d="M46.5 8.75 Q50 7 53.5 8.75 L82.5 23.25 Q86 25 86 29 L86 57 Q86 61 83 63.7 L53 90.3 Q50 93 47 90.3 L17 63.7 Q14 61 14 57 L14 29 Q14 25 17.5 23.25 Z"
          stroke="currentColor"
          strokeWidth="8"
          strokeLinejoin="round"
        />
        {/* Medical cross core */}
        <rect x="44" y="34" width="12" height="32" rx="2" fill="#10B981" />
        <rect x="34" y="44" width="32" height="12" rx="2" fill="#10B981" />
      </svg>
    </span>
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-2.5", className)} aria-label="MediVault ZK home">
      <LogoMark />
      <span className="font-display text-[15px] font-bold tracking-[-0.03em] text-fg">
        MediVault<span className="ml-[2px] font-bold tracking-[0.02em] text-[#10B981]">ZK</span>
      </span>
    </Link>
  );
}
