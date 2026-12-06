import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useI18n, locale } from "@/lib/i18n";
import { fmt, short } from "@/lib/stellar";
import type { Line } from "@/lib/fiado";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";

export function Screen({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("px-5 pb-32 pt-2 space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300", className)}>{children}</div>;
}

export function Title({ kicker, children, art }: { kicker?: string; children: ReactNode; art?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 pt-2">
      <div>
        {kicker && <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-soft">{kicker}</p>}
        <h1 className="text-[30px] font-semibold leading-[1.05] tracking-[-0.035em] whitespace-pre-line">{children}</h1>
      </div>
      {art && <div className="float -mb-2 shrink-0" style={{ ["--r" as string]: "-6deg" }}>{art}</div>}
    </div>
  );
}

export function Card({ children, className, tone }: { children: ReactNode; className?: string; tone?: "butter" | "peach" | "sky" | "mint" | "lilac" | "ink" }) {
  const tones = {
    butter: "bg-butter", peach: "bg-peach", sky: "bg-sky", mint: "bg-dolar-tint", lilac: "bg-lilac",
    ink: "bg-ink text-paper",
  } as const;
  return <div className={cn("rounded-[24px] p-4", tone ? tones[tone] : "bg-card shadow-[var(--shadow-soft)]", className)}>{children}</div>;
}

export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("text-[13px] text-ink-soft", className)}>{children}</p>;
}

export function Stat({ label, value, sub, className, valueClass }: { label: string; value: ReactNode; sub?: ReactNode; className?: string; valueClass?: string }) {
  return (
    <div className={className}>
      <Label>{label}</Label>
      <p className={cn("num text-[22px] leading-tight mt-0.5", valueClass)}>{value}</p>
      {sub && <p className="text-xs text-ink-soft mt-0.5">{sub}</p>}
    </div>
  );
}

/** How far bitcoin can fall before the tab becomes collectable (120 %). Humans read this,
 *  not a coverage ratio: "1758 %" means nothing, "BTC can drop 93 %" does. */
export const cushion = (hp: number) => Math.max(0, Math.min(99, Math.floor((1 - 120 / hp) * 100)));
const CUSH = { es: "aguanta", pt: "aguenta", en: "can drop" } as const;
export const cushionText = (hp: number, lang: string) =>
  hp < 120 ? null : `${CUSH[lang as keyof typeof CUSH] ?? CUSH.es} −${cushion(hp)} % BTC`;

export const marginTone = (hp: number | null) =>
  hp === null ? "text-ink-soft" : hp >= 150 ? "text-dolar" : hp >= 120 ? "text-sats-edge" : "text-margen";

/**
 * Margin gauge (half dial). Scale 100 % → 250 %+, three zones the contracts actually enforce:
 *   < 120 % past due (anyone may liquidate) · 120–150 % careful (no new payments) · ≥ 150 % healthy.
 * The needle shows the real margin; with no debt there is no needle and the center says so.
 */
const G_MIN = 100, G_MAX = 250;
export function MarginRing({ hp, size = 128, onDark, hasBacking = true }: { hp: number | null; size?: number; onDark?: boolean; hasBacking?: boolean }) {
  const { t, lang } = useI18n();
  const cx = 60, cy = 58, r = 46;
  const ang = (v: number) => Math.PI + ((Math.min(Math.max(v, G_MIN), G_MAX) - G_MIN) / (G_MAX - G_MIN)) * Math.PI;
  const pt = (v: number, rr = r) => [cx + rr * Math.cos(ang(v)), cy + rr * Math.sin(ang(v))] as const;
  const arc = (a: number, b: number) => {
    const [x1, y1] = pt(a), [x2, y2] = pt(b);
    return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };
  const ink = onDark ? "#2A1600" : "var(--ink)";
  const dim = hp === null ? 0.35 : 1;
  const tone = hp === null ? ink : hp >= 150 ? "var(--dolar)" : hp >= 120 ? (onDark ? "#7a3d00" : "var(--sats-edge)") : "var(--margen)";
  const [nx, ny] = hp === null ? [cx, cy] : pt(hp, r - 14);
  // Big: the state in words. Small: how much bitcoin can fall before anyone may collect.
  const big = hp === null ? "—" : t(hp >= 150 ? "margin_safe" : hp >= 120 ? "margin_warn" : "margin_risk");
  const sub = hp !== null ? (cushionText(hp, lang) ?? t("collect_half"))
    : hasBacking ? t("margin_none") : t("no_backing");
  return (
    <div className="relative" style={{ width: size, height: size * 0.78 }}>
      <svg viewBox="0 0 120 94" className="w-full h-full overflow-visible">
        <g opacity={dim} strokeWidth="10" fill="none">
          <path d={arc(G_MIN, 119)} stroke="var(--margen)" />
          <path d={arc(121, 149)} stroke={onDark ? "#ffe2b0" : "var(--sats)"} />
          <path d={arc(151, G_MAX)} stroke="var(--dolar)" />
        </g>
        {[120, 150].map((v) => {
          const [x1, y1] = pt(v, r + 6), [x2, y2] = pt(v, r - 6), [lx, ly] = pt(v, r + 14);
          return (
            <g key={v}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={ink} strokeWidth="1.8" strokeLinecap="round" />
              <text x={lx} y={ly + 2} textAnchor="middle" fontSize="8" fontFamily="JetBrains Mono" fill={ink} opacity=".75">{v}</text>
            </g>
          );
        })}
        {hp !== null && (
          <g style={{ transition: "all .8s ease" }}>
            <line x1={cx} y1={cy} x2={nx} y2={ny} stroke={ink} strokeWidth="3.2" strokeLinecap="round" />
            <circle cx={cx} cy={cy} r="5" fill={ink} />
            <circle cx={cx} cy={cy} r="2" fill={tone} />
          </g>
        )}
        <text x={cx} y={hp === null ? cy - 2 : cy + 20} textAnchor="middle" fontSize={hp === null ? 20 : 15} fontWeight="700"
          fontFamily="Inter" letterSpacing="-0.5" fill={hp === null ? ink : tone}>{big}</text>
        <text x={cx} y={hp === null ? cy + 14 : cy + 31} textAnchor="middle" fontSize="7.5" fontFamily="JetBrains Mono"
          fill={ink} opacity=".75" style={{ textTransform: "uppercase", letterSpacing: "0.08em" }}>{sub}</text>
      </svg>
    </div>
  );
}

export function MarginPill({ hp }: { hp: number | null }) {
  const { t } = useI18n();
  const [txt, cls] =
    hp === null ? [t("margin_none"), "bg-dolar-tint text-dolar"]
    : hp >= 150 ? [t("margin_safe"), "bg-dolar-tint text-dolar"]
    : hp >= 120 ? [t("margin_warn"), "bg-sats-tint text-sats-edge"]
    : [t("margin_risk"), "bg-margen-tint text-margen"];
  return <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold", cls)}><i className="size-1.5 rounded-full bg-current" />{txt}</span>;
}

/** The libreta itself: ruled notebook paper, red margin, handwritten entries */
export function Libreta({ lines, empty }: { lines: Line[]; empty: string }) {
  const { lang } = useI18n();
  const rows = lines.slice().reverse();
  return (
    <div className="ruled rounded-[20px] bg-[color-mix(in_oklab,var(--card-bg)_92%,var(--butter))] shadow-[var(--shadow-soft)] pl-10 pr-4 py-2 relative overflow-hidden">
      <div className="absolute left-2 top-0 bottom-0 flex flex-col justify-around py-3">
        {[0, 1, 2, 3].map((i) => <i key={i} className="size-2.5 rounded-full bg-paper shadow-[inset_0_1px_2px_rgba(0,0,0,.18)]" />)}
      </div>
      {rows.length === 0 && <p className="font-hand text-[22px] leading-8 text-ink-soft py-4">{empty}</p>}
      {rows.map((l, i) => (
        <div key={i} className="flex items-baseline justify-between gap-3 leading-8 min-h-8">
          <div className="min-w-0">
            <span className="font-hand text-[24px] text-ink">{l.memo.replace(/_/g, " ")}</span>
            <span className="ml-2 font-mono text-[11px] text-ink-soft">{short(l.payee)} · {new Date(Number(l.timestamp) * 1000).toLocaleDateString(locale(lang), { day: "numeric", month: "short" })}</span>
          </div>
          <span className="font-hand text-[24px] text-margen whitespace-nowrap">−${fmt(l.amount, 2, locale(lang))}</span>
        </div>
      ))}
    </div>
  );
}

export function Sheet({ open, onOpenChange, title, description, art, children }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; art?: ReactNode; children: ReactNode;
}) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-[430px] rounded-t-[28px] bg-paper border-0">
        <DrawerHeader className="text-left flex-row items-center gap-3">
          {art}
          <div>
            <DrawerTitle className="text-[22px] font-semibold tracking-tight">{title}</DrawerTitle>
            {description && <DrawerDescription className="text-ink-soft">{description}</DrawerDescription>}
          </div>
        </DrawerHeader>
        <div className="px-4 pb-8 space-y-4">{children}</div>
      </DrawerContent>
    </Drawer>
  );
}

/** Big field used for amounts and addresses */
export function Field({ label, value, onChange, suffix, placeholder, mono, inputMode, className }: {
  label: string; value: string; onChange: (v: string) => void; suffix?: ReactNode; placeholder?: string; mono?: boolean;
  inputMode?: "decimal" | "text"; className?: string;
}) {
  return (
    <label className={cn("block rounded-2xl bg-card shadow-[var(--shadow-soft)] px-4 pt-2.5 pb-2 focus-within:ring-2 focus-within:ring-renglon/50", className)}>
      <span className="text-[12px] text-ink-soft">{label}</span>
      <span className="flex items-center gap-2">
        <input
          value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} inputMode={inputMode}
          className={cn("w-full bg-transparent outline-none text-[17px] font-medium placeholder:text-ink-soft/60 py-1", mono && "font-mono text-[14px]")}
        />
        {suffix && <span className="text-sm font-semibold text-ink-soft shrink-0">{suffix}</span>}
      </span>
    </label>
  );
}

export function Chips<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-full bg-paper-2 p-1">
      {options.map((o) => (
        <button key={o.id} onClick={() => onChange(o.id)}
          className={cn("flex-1 h-9 rounded-full text-[14px] font-semibold transition-colors", o.id === value ? "bg-ink text-paper shadow" : "text-ink-soft")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
