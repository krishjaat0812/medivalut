"use client";

import { useEffect, useState } from "react";
import { CircleUserRound, Menu, X } from "lucide-react";
import { VIBRANT_VIDEO_URL } from "@/lib/media";

const NAV_LINKS = [
  { label: "Home", href: "#home", active: true },
  { label: "Our Approach", href: "#approach", active: false },
  { label: "Healing Methods", href: "#methods", active: false },
];

const AVATARS = [
  "https://images.pexels.com/photos/774909/pexels-photo-774909.jpeg?auto=compress&cs=tinysrgb&w=100",
  "https://images.pexels.com/photos/1222271/pexels-photo-1222271.jpeg?auto=compress&cs=tinysrgb&w=100",
  "https://images.pexels.com/photos/1239291/pexels-photo-1239291.jpeg?auto=compress&cs=tinysrgb&w=100",
  "https://images.pexels.com/photos/697509/pexels-photo-697509.jpeg?auto=compress&cs=tinysrgb&w=100",
];

// 9 squares in a triangle (rows of 1, 3, 5) inside a 20x20 box.
const TRIANGLE_DOTS: Array<[number, number]> = [
  [8.75, 0],
  [0, 8.75],
  [8.75, 8.75],
  [17.5, 8.75],
  [0, 17.5],
  [4.375, 17.5],
  [8.75, 17.5],
  [13.125, 17.5],
  [17.5, 17.5],
];

const LOGO_PATH =
  "M 128 128 C 198.692 128 256 185.308 256 256 L 151.883 256 C 149.812 220.307 120.213 192 84 192 C 47.787 192 18.188 220.307 16.117 256 L 0 256 C 0 185.308 57.308 128 128 128 Z M 104.117 0 C 106.188 35.694 135.787 64 172 64 C 208.213 64 237.812 35.694 239.883 0 L 256 0 C 256 70.692 198.692 128 128 128 C 57.308 128 0 70.692 0 0 Z";

export function VibrantHero() {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <section
      id="home"
      className="vw-root relative flex h-screen w-full flex-col overflow-hidden bg-ink text-white"
    >
      <video
        className="absolute inset-0 h-full w-full object-cover"
        src={VIBRANT_VIDEO_URL}
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
      />

      {/* Theme overlay: MediVault navy base with mint and cyan glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/70 via-ink/25 to-ink/90"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_15%_20%,rgba(98,230,196,0.16),transparent_65%),radial-gradient(50%_45%_at_85%_75%,rgba(118,201,232,0.14),transparent_65%)]"
      />

      {/* Navigation */}
      <nav className="relative z-20 flex items-center justify-between px-5 pt-6 sm:px-8 sm:pt-8 md:px-16 lg:px-20">
        <a href="#home" aria-label="Vibrant Wellness home" className="shrink-0">
          <svg
            className="h-8 w-8 md:h-9 md:w-9"
            viewBox="0 0 256 256"
            fill="white"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path d={LOGO_PATH} />
          </svg>
        </a>

        <div className="liquid-glass hidden rounded-full px-8 py-3 md:flex md:items-center md:gap-8">
          {NAV_LINKS.map((link) => (
            <a
              key={link.label}
              href={link.href}
              className={
                link.active
                  ? "text-sm font-medium text-white"
                  : "text-sm font-medium text-white/70 transition duration-300 hover:opacity-100"
              }
            >
              {link.label}
            </a>
          ))}
        </div>

        <span
          aria-label="Account"
          className="liquid-glass hidden h-10 w-10 items-center justify-center rounded-full md:flex"
        >
          <CircleUserRound className="h-5 w-5 text-white/80" strokeWidth={1.5} />
        </span>

        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          aria-controls="vibrant-mobile-menu"
          className="liquid-glass relative z-50 flex h-10 w-10 items-center justify-center rounded-full md:hidden"
        >
          <Menu
            className={`absolute inset-0 m-auto h-5 w-5 text-white/80 transition-all duration-300 ${
              menuOpen ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100"
            }`}
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <X
            className={`absolute inset-0 m-auto h-5 w-5 text-white/80 transition-all duration-300 ${
              menuOpen ? "rotate-0 scale-100 opacity-100" : "rotate-90 scale-0 opacity-0"
            }`}
            strokeWidth={1.5}
            aria-hidden="true"
          />
        </button>
      </nav>

      {/* Mobile menu overlay */}
      <div
        id="vibrant-mobile-menu"
        aria-hidden={!menuOpen}
        className={`fixed inset-0 z-10 flex flex-col items-center justify-center bg-black/80 backdrop-blur-xl transition-all duration-500 ease-out md:hidden ${
          menuOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <div
          className={`flex flex-col items-center gap-8 transition-transform duration-500 ease-out ${
            menuOpen ? "translate-y-0" : "-translate-y-8"
          }`}
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.label}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              tabIndex={menuOpen ? 0 : -1}
              className={`text-2xl font-medium transition duration-300 ${
                link.active ? "text-white" : "text-white/70 hover:opacity-100"
              }`}
            >
              {link.label}
            </a>
          ))}

          <div className="mt-2 flex flex-col items-center gap-3">
            <span className="liquid-glass flex h-12 w-12 items-center justify-center rounded-full">
              <CircleUserRound className="h-5 w-5 text-white/80" strokeWidth={1.5} />
            </span>
            <span className="text-sm font-light text-white/60">Account</span>
          </div>
        </div>
      </div>

      {/* Main content */}
      <main
        className={`relative z-10 flex flex-1 flex-col justify-between px-5 pb-8 pt-0 transition-opacity duration-300 sm:px-8 sm:pb-10 md:px-16 md:pb-12 lg:px-20 ${
          menuOpen ? "pointer-events-none opacity-0 md:pointer-events-auto md:opacity-100" : "opacity-100"
        }`}
      >
        <div className="mt-14 max-w-2xl sm:mt-20 md:mt-28">
          <div className="liquid-glass mb-5 inline-flex items-center gap-2.5 rounded-full px-3 py-1.5 sm:mb-6 sm:gap-3 sm:px-4 sm:py-2">
            <div className="flex -space-x-2">
              {AVATARS.map((src) => (
                <img
                  key={src}
                  src={src}
                  alt=""
                  width={24}
                  height={24}
                  className="h-5 w-5 rounded-full border-2 border-white/20 object-cover sm:h-6 sm:w-6"
                />
              ))}
            </div>
            <span className="text-xs font-light text-white/80 sm:text-sm">
              our path to natural wellness
            </span>
          </div>

          <h1 className="text-4xl font-normal leading-[1.05] tracking-[-0.05em] text-white sm:text-5xl md:text-6xl lg:text-7xl">
            Heal Your Body
            <br />
            <span className="bg-gradient-to-r from-white via-[#b8f3e6] to-[#62E6C4] bg-clip-text text-transparent">
              Naturally
            </span>
          </h1>

          <p className="mt-4 text-sm font-light text-white/70 sm:mt-5 sm:text-base md:text-lg">
            Holistic wellness. Transformative results.
          </p>

          <a
            href="/register"
            className="liquid-glass mt-6 inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-medium text-white shadow-[0_0_40px_-12px_rgba(98,230,196,0.6)] transition duration-300 hover:bg-white/10 sm:mt-8 sm:px-7 sm:py-3.5"
          >
            Begin Your Journey
          </a>
        </div>

        <div className="flex flex-wrap items-end gap-6 sm:gap-10 md:gap-16">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="relative h-5 w-5 shrink-0" aria-hidden="true">
              {TRIANGLE_DOTS.map(([left, top], index) => (
                <span
                  key={index}
                  className="absolute h-[2.5px] w-[2.5px] bg-white/60"
                  style={{ left: `${left}px`, top: `${top}px` }}
                />
              ))}
            </div>
            <div>
              <div className="text-xl font-normal text-white sm:text-2xl md:text-3xl">48 Hours</div>
              <div className="text-xs font-light text-white/60 sm:text-sm">Initial Consultation</div>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <div className="grid shrink-0 grid-cols-3 gap-[2px]" aria-hidden="true">
              {Array.from({ length: 9 }).map((_, index) => {
                const row = Math.floor(index / 3);
                const col = index % 3;
                return (
                  <span
                    key={index}
                    className={`h-1 w-1 rounded-[1px] ${
                      (row + col) % 2 === 0 ? "bg-white/60" : "bg-white/0"
                    }`}
                  />
                );
              })}
            </div>
            <div>
              <div className="text-xl font-normal text-white sm:text-2xl md:text-3xl">
                Initial Consultation
              </div>
              <div className="text-xs font-light text-white/60 sm:text-sm">Healing Sessions</div>
            </div>
          </div>
        </div>
      </main>
    </section>
  );
}
