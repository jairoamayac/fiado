import { cn } from "@/lib/utils";

/** App mark: a bold "f" whose crossbar is a ruled notebook line ending in a coin (public/icon.svg). */
export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <img src="/icon.svg" width={size} height={size} alt="" aria-hidden draggable={false}
      className={cn("shrink-0", className)} style={{ width: size, height: size, borderRadius: size * 0.28 }} />
  );
}

/** Wordmark: lowercase "fiado", the dot of the i is a bitcoin-orange coin. */
export function Wordmark({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 select-none", className)}>
      <LogoMark size={30} />
      <span className={cn("text-[22px] font-extrabold tracking-[-0.04em] leading-none relative", light ? "text-paper" : "text-ink")}>
        fiado
      </span>
    </span>
  );
}
