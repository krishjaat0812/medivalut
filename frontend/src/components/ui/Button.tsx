"use client";

import Link from "next/link";
import { forwardRef } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "dangerSolid";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary:
    "bg-gradient-to-r from-mint to-cyan text-[#04121a] hover:brightness-110 shadow-[0_10px_30px_-12px_rgba(98,230,196,0.7)] font-semibold",
  secondary:
    "border border-line/[0.12] bg-line/[0.03] text-fg hover:bg-line/[0.07] hover:border-line/[0.2] font-medium",
  ghost: "text-sub hover:text-fg hover:bg-line/[0.06] font-medium",
  danger: "border border-red-400/25 bg-red-400/[0.07] text-red-300 hover:bg-red-400/[0.14] font-medium",
  dangerSolid: "bg-red-400/90 text-[#1a0606] hover:bg-red-400 font-semibold",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-xs gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-xl",
  lg: "h-12 px-6 text-[15px] gap-2 rounded-xl",
};

interface BaseProps {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export interface ButtonProps extends BaseProps, React.ButtonHTMLAttributes<HTMLButtonElement> {}

export const buttonClass = ({ variant = "primary", size = "md", className }: BaseProps) =>
  cn(
    "inline-flex items-center justify-center whitespace-nowrap transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none select-none",
    variants[variant],
    sizes[size],
    className
  );

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, className, children, disabled, type, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type={type ?? "button"}
      disabled={disabled || loading}
      className={buttonClass({ variant, size, className })}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
});

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  ...rest
}: BaseProps & React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  // External links use a plain anchor; internal use Next Link.
  if (href.startsWith("http")) {
    return (
      <a href={href} className={buttonClass({ variant, size, className })} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={buttonClass({ variant, size, className })} {...rest}>
      {children}
    </Link>
  );
}
