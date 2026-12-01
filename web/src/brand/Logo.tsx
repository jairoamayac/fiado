import { cn } from "@/lib/utils";

/** App mark: a rounded notebook tile, orange cover, stitched spine, a ₿ "tab" on the edge. */
export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={className} aria-hidden>
      <defs>
        <linearGradient id="lm" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFC067" /><stop offset=".6" stopColor="#F7931A" /><stop offset="1" stopColor="#C66A00" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="40" height="40" rx="12" fill="url(#lm)" />
      <path d="M13 10v28" stroke="#FFE3B8" strokeWidth="2" strokeDasharray="2.5 3.2" strokeLinecap="round" />
      <path d="M19.5 17h12M19.5 23h12M19.5 29h7" stroke="#2A1600" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="35" cy="31" r="5.5" fill="#16161D" />
      <path d="M33.8 28.4v5.2M33 29.2h2.4a1 1 0 0 1 0 2H33h2.6a1 1 0 0 1 0 2H33" stroke="#F7931A" strokeWidth="1.3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <ellipse cx="15" cy="9" rx="7" ry="2" fill="#fff" opacity=".4" />
    </svg>
  );
}

/** Wordmark: lowercase "fiado", the dot of the i is a bitcoin-orange coin. */
export function Wordmark({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 select-none", className)}>
      <LogoMark size={30} />
      <span className={cn("text-[22px] font-extrabold tracking-[-0.04em] leading-none relative", light ? "text-paper" : "text-ink")}>
        f<span className="relative">ı<span className="absolute left-1/2 -translate-x-1/2 -top-[2px] size-[7px] rounded-full bg-sats ring-[1.5px] ring-ink" /></span>ado
      </span>
    </span>
  );
}
