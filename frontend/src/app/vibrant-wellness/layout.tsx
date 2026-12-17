import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Vibrant Wellness — Heal Your Body Naturally",
  description: "Holistic wellness. Transformative results.",
};

export default function VibrantWellnessLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link
        href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap"
        rel="stylesheet"
      />
      <div className="vw-root">{children}</div>
    </>
  );
}
