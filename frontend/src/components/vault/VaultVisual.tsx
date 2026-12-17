"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Fingerprint, HeartPulse, LockKeyhole, ShieldCheck } from "lucide-react";

/**
 * Hero visual: a CSS-3D vault.
 * A glowing health record sits inside a shield, wrapped by rotating rings.
 * Floating private data panels orbit around it. On a loop the record
 * transforms from "encrypted" to a "verified proof" badge.
 */
export function VaultVisual() {
  const reduce = useReducedMotion();

  return (
    <div className="vault-perspective relative mx-auto aspect-square w-full max-w-[560px]" aria-hidden>
      {/* Halo lighting */}
      <div className="absolute inset-[8%] rounded-full bg-[radial-gradient(circle_at_50%_45%,rgba(98,230,196,0.22),rgba(118,201,232,0.08)_42%,transparent_68%)] blur-2xl" />
      <div className="absolute inset-[22%] rounded-full bg-mint/10 blur-3xl" />

      {/* Particle field */}
      <div className="absolute inset-0">
        {PARTICLES.map((p, i) => (
          <motion.span
            key={i}
            className="absolute h-1 w-1 rounded-full bg-mint/70"
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
            animate={reduce ? undefined : { opacity: [0.15, 0.9, 0.15], y: [0, -p.drift, 0] }}
            transition={{ duration: p.dur, repeat: Infinity, ease: "easeInOut", delay: p.delay }}
          />
        ))}
      </div>

      {/* Orbit rings */}
      <div className="absolute inset-0 flex items-center justify-center [transform-style:preserve-3d]">
        <motion.div
          className="absolute h-[78%] w-[78%] rounded-full border border-mint/20"
          style={{ transform: "rotateX(68deg) rotateZ(12deg)" }}
          animate={reduce ? undefined : { rotateZ: [12, 372] }}
          transition={{ duration: 34, repeat: Infinity, ease: "linear" }}
        >
          <span className="absolute left-1/2 top-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-mint shadow-[0_0_14px_3px_rgba(98,230,196,0.7)]" />
        </motion.div>
        <motion.div
          className="absolute h-[64%] w-[64%] rounded-full border border-cyan/25 [border-style:dashed]"
          style={{ transform: "rotateX(72deg) rotateZ(-20deg)" }}
          animate={reduce ? undefined : { rotateZ: [-20, -380] }}
          transition={{ duration: 26, repeat: Infinity, ease: "linear" }}
        >
          <span className="absolute left-0 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan shadow-[0_0_12px_2px_rgba(118,201,232,0.7)]" />
        </motion.div>
      </div>

      {/* Light trails */}
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 560 560" fill="none">
        <defs>
          <linearGradient id="trailA" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#62E6C4" stopOpacity="0" />
            <stop offset="50%" stopColor="#62E6C4" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#76C9E8" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="trailB" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#76C9E8" stopOpacity="0" />
            <stop offset="50%" stopColor="#76C9E8" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#62E6C4" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M80 360 C 170 420, 240 430, 280 360" stroke="url(#trailA)" strokeWidth="1.5" />
        <path d="M480 190 C 420 120, 340 118, 290 190" stroke="url(#trailB)" strokeWidth="1.5" />
        <path d="M140 150 C 190 100, 230 100, 262 150" stroke="url(#trailA)" strokeWidth="1" />
      </svg>

      {/* Floating translucent data panels */}
      <FloatPanel
        className="left-0 top-[14%] w-[168px]"
        delay={0}
        tilt={{ rotateY: 14, rotateX: 4 }}
        icon={<HeartPulse className="h-3.5 w-3.5 text-mint" />}
        label="Heart rate"
        value="72 bpm"
        bars={[38, 62, 48, 80, 56, 70]}
        reduce={!!reduce}
      />
      <FloatPanel
        className="right-[-4%] top-[24%] w-[176px]"
        delay={1.4}
        tilt={{ rotateY: -16, rotateX: 5 }}
        icon={<Fingerprint className="h-3.5 w-3.5 text-cyan" />}
        label="Identity"
        value="Patient #4821"
        hidden
        reduce={!!reduce}
      />
      <FloatPanel
        className="bottom-[10%] left-[4%] w-[176px]"
        delay={2.3}
        tilt={{ rotateY: 12, rotateX: -6 }}
        icon={<LockKeyhole className="h-3.5 w-3.5 text-mint" />}
        label="Lab result"
        value="HbA1c 6.2"
        hidden
        reduce={!!reduce}
      />
      <FloatPanel
        className="bottom-[16%] right-[0%] w-[164px]"
        delay={0.8}
        tilt={{ rotateY: -14, rotateX: -4 }}
        icon={<ShieldCheck className="h-3.5 w-3.5 text-cyan" />}
        label="Proof"
        value="Condition met"
        verified
        reduce={!!reduce}
      />

      {/* Core: rotating security rings + shield + record */}
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="relative flex h-[46%] w-[46%] items-center justify-center [transform-style:preserve-3d]">
          <motion.div
            className="absolute inset-[-14%] rounded-full border border-mint/30"
            animate={reduce ? undefined : { rotate: 360 }}
            transition={{ duration: 22, repeat: Infinity, ease: "linear" }}
          >
            <span className="absolute left-1/2 top-0 h-1.5 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-r from-transparent via-mint to-transparent" />
          </motion.div>
          <motion.div
            className="absolute inset-[-2%] rounded-full border border-cyan/25"
            animate={reduce ? undefined : { rotate: -360 }}
            transition={{ duration: 30, repeat: Infinity, ease: "linear" }}
          >
            <span className="absolute left-1/2 bottom-0 h-1.5 w-12 -translate-x-1/2 translate-y-1/2 rounded-full bg-gradient-to-r from-transparent via-cyan to-transparent" />
          </motion.div>
          <span className="absolute inset-[4%] rounded-full border border-mint/25 animate-pulse-ring" />
          <span className="absolute inset-[4%] rounded-full border border-mint/20 animate-pulse-ring [animation-delay:1.4s]" />

          {/* Shield */}
          <motion.div
            className="relative flex h-[74%] w-[74%] items-center justify-center"
            animate={reduce ? undefined : { y: [0, -8, 0] }}
            transition={{ duration: 6.5, repeat: Infinity, ease: "easeInOut" }}
            style={{ transformStyle: "preserve-3d" }}
          >
            <svg viewBox="0 0 120 136" className="absolute inset-0 h-full w-full drop-shadow-[0_0_24px_rgba(98,230,196,0.35)]">
              <defs>
                <linearGradient id="shieldFill" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#62E6C4" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#76C9E8" stopOpacity="0.05" />
                </linearGradient>
                <linearGradient id="shieldStroke" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#62E6C4" />
                  <stop offset="100%" stopColor="#76C9E8" />
                </linearGradient>
              </defs>
              <path
                d="M60 6 14 22v38c0 32 20 58 46 68 26-10 46-36 46-68V22L60 6Z"
                fill="url(#shieldFill)"
                stroke="url(#shieldStroke)"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path
                d="M60 18 26 30v30c0 24 15 44 34 52 19-8 34-28 34-52V30L60 18Z"
                fill="none"
                stroke="#62E6C4"
                strokeOpacity="0.18"
                strokeWidth="1"
                strokeDasharray="3 5"
              />
            </svg>

            {/* Encrypted health record inside the shield */}
            <motion.div
              className="relative flex h-[52%] w-[42%] flex-col items-center justify-center gap-1.5 rounded-xl border border-mint/35 bg-[#0b1424]/80 shadow-[0_0_30px_-4px_rgba(98,230,196,0.5)] backdrop-blur"
              animate={reduce ? undefined : { rotateY: [-10, 10, -10] }}
              transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
            >
              <div className="absolute inset-x-2 top-2 h-px bg-gradient-to-r from-transparent via-mint/60 to-transparent" />
              <div className="flex flex-col gap-1 opacity-80">
                <span className="h-1 w-8 rounded-full bg-mint/50" />
                <span className="h-1 w-11 rounded-full bg-cyan/40" />
                <span className="h-1 w-6 rounded-full bg-mint/30" />
              </div>
              <motion.span
                className="text-mint"
                animate={reduce ? undefined : { opacity: [0.65, 1, 0.65], scale: [1, 1.06, 1] }}
                transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
              >
                <LockKeyhole className="h-4 w-4" />
              </motion.span>
              <div className="absolute inset-0 overflow-hidden rounded-xl">
                <div className="absolute inset-x-0 h-8 bg-gradient-to-b from-transparent via-mint/20 to-transparent animate-scan" />
              </div>
            </motion.div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

const PARTICLES = [
  { x: 12, y: 30, drift: 14, dur: 5.2, delay: 0 },
  { x: 28, y: 8, drift: 10, dur: 6.4, delay: 0.6 },
  { x: 46, y: 4, drift: 16, dur: 7.1, delay: 1.2 },
  { x: 70, y: 6, drift: 12, dur: 5.8, delay: 0.3 },
  { x: 88, y: 18, drift: 18, dur: 6.8, delay: 1.8 },
  { x: 94, y: 52, drift: 10, dur: 5.4, delay: 0.9 },
  { x: 90, y: 84, drift: 14, dur: 7.4, delay: 2.2 },
  { x: 70, y: 94, drift: 12, dur: 6.1, delay: 0.5 },
  { x: 48, y: 96, drift: 16, dur: 5.6, delay: 1.5 },
  { x: 24, y: 90, drift: 10, dur: 6.9, delay: 2.5 },
  { x: 6, y: 68, drift: 14, dur: 5.9, delay: 1.1 },
  { x: 18, y: 52, drift: 12, dur: 6.6, delay: 2.9 },
];

function FloatPanel({
  className,
  tilt,
  delay,
  icon,
  label,
  value,
  bars,
  hidden,
  verified,
  reduce,
}: {
  className?: string;
  tilt: { rotateX: number; rotateY: number };
  delay: number;
  icon: React.ReactNode;
  label: string;
  value: string;
  bars?: number[];
  hidden?: boolean;
  verified?: boolean;
  reduce: boolean;
}) {
  return (
    <motion.div
      className={`absolute z-10 rounded-xl border border-line/[0.1] bg-surface/80 p-3 shadow-soft backdrop-blur-xl ${className}`}
      style={{ transform: `perspective(900px) rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg)` }}
      animate={reduce ? undefined : { y: [0, -10, 0] }}
      transition={{ duration: 6 + delay * 0.4, repeat: Infinity, ease: "easeInOut", delay }}
    >
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-md border border-line/[0.08] bg-line/[0.04]">
          {icon}
        </span>
        <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-muted">{label}</p>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="truncate text-[13px] font-semibold text-fg">{value}</p>
        {verified ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-mint/25 bg-mint/10 px-1.5 py-0.5 text-[9px] font-semibold text-mint">
            <ShieldCheck className="h-2.5 w-2.5" />
            verified
          </span>
        ) : null}
      </div>
      {hidden ? (
        <div className="mt-2 flex items-center gap-1.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <motion.span
              key={i}
              className="h-1.5 flex-1 rounded-full bg-mint/40"
              animate={reduce ? undefined : { opacity: [0.25, 0.85, 0.25] }}
              transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.16 }}
            />
          ))}
        </div>
      ) : null}
      {bars ? (
        <div className="mt-2.5 flex h-6 items-end gap-1">
          {bars.map((h, i) => (
            <motion.span
              key={i}
              className="w-full rounded-sm bg-gradient-to-t from-cyan/40 to-mint/80"
              style={{ height: `${h}%` }}
              animate={reduce ? undefined : { scaleY: [1, 0.72 + (i % 3) * 0.12, 1] }}
              transition={{ duration: 1.8 + i * 0.2, repeat: Infinity, ease: "easeInOut", delay: i * 0.1 }}
            />
          ))}
        </div>
      ) : null}
    </motion.div>
  );
}
