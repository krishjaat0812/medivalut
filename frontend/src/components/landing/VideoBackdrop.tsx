import { VIBRANT_VIDEO_URL } from "@/lib/media";

export function VideoBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <video
        className="absolute inset-0 h-full w-full object-cover"
        src={VIBRANT_VIDEO_URL}
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        tabIndex={-1}
      />
      {/* Navy overlay keeps the text readable over the bright video */}
      <div className="absolute inset-0 bg-gradient-to-b from-ink/85 via-ink/75 to-ink/95" />
      {/* Mint and cyan glow to match the MediVault palette */}
      <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_15%_20%,rgba(98,230,196,0.14),transparent_65%),radial-gradient(50%_45%_at_85%_75%,rgba(118,201,232,0.12),transparent_65%)]" />
    </div>
  );
}
