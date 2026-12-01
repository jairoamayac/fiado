import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n, locale } from "@/lib/i18n";
import { useFiado, ago } from "@/lib/fiado";
import { useWallet } from "@/lib/wallet";
import { IDS, fmt, toUnits, v } from "@/lib/stellar";
import { ClayCoin, ClayLibreta, ClayShield, ClayDollar, IconPay, IconCollect, IconBitcoin, IconDollar, IconDownload, IconGuard, IconCheck } from "@/brand/icons";
import { Card, Screen, MarginRing, MarginPill, Libreta, Sheet, Field, Label, Chips } from "./kit";
import type { Tab } from "./App";

const money = (n: number, l: string) => n.toLocaleString(locale(l as "es"), { style: "currency", currency: "USD", maximumFractionDigits: 2 });

export function Home({ go }: { go: (t: Tab) => void }) {
  const { t, lang } = useI18n();
  const w = useWallet();
  const f = useFiado();
  const { s, M, hp } = f;
  const [sheet, setSheet] = useState<null | "backing" | "repay" | "mandate">(null);
  const hasPos = !!s.pos && s.pos.collateral > 0n;
  const name = w.kind === "privy" && w.label?.includes("@") ? w.label.split("@")[0] : null;

  return (
    <Screen>
      <div className="flex items-center justify-between pt-1">
        <div>
          <p className="text-ink-soft text-[15px]">{t("hello")}{name ? `, ${name}` : ""}</p>
          <h1 className="text-[26px] font-semibold tracking-[-0.03em]">{t("your_libreta")}</h1>
        </div>
        <MarginPill hp={hp} />
      </div>

      {/* Hero: how much you can pay */}
      <div className="relative overflow-hidden rounded-[28px] p-5 text-hero-ink shadow-[var(--shadow-hero)]"
        style={{ background: "linear-gradient(145deg, var(--hero-from), var(--hero-to))" }}>
        <div className="absolute -right-6 -top-6 size-40 rounded-full bg-white/15 blur-2xl" />
        <div className="relative flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[14px] font-medium opacity-80">{t("available")}</p>
            {f.loading ? <Skeleton className="h-12 w-40 bg-black/10 mt-1" /> : (
              <p className="num text-[46px] leading-[1.05] mt-1">{money(f.room, lang)}</p>
            )}
            <p className="font-mono text-[12px] opacity-75 mt-1">{M.symbol} · {t("market")}</p>
          </div>
          <MarginRing hp={hp} size={104} onDark />
        </div>
        <div className="relative mt-4 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-white/25 backdrop-blur px-3 py-2.5">
            <p className="text-[12px] opacity-75">{t("backing")}</p>
            <p className="num text-[17px]">{fmt(s.pos?.collateral, 5, locale(lang))} <span className="text-[12px] font-semibold opacity-70">tBTC</span></p>
            <p className="text-[11px] opacity-70">≈ {money(f.collUsd, lang)}</p>
          </div>
          <div className="rounded-2xl bg-white/25 backdrop-blur px-3 py-2.5">
            <p className="text-[12px] opacity-75">{t("debt")}</p>
            <p className="num text-[17px]">{money(f.debt, lang)}</p>
            <p className="text-[11px] opacity-70">{t("margin_hint").split("·")[0]}</p>
          </div>
        </div>
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-4 gap-2">
        {([
          ["quick_pay", <IconPay key="p" />, () => go("pay"), "bg-sats-tint text-sats-edge"],
          ["quick_collect", <IconCollect key="c" />, () => go("collect"), "bg-sky text-renglon"],
          ["quick_deposit", <IconBitcoin key="b" />, () => setSheet("backing"), "bg-butter text-sats-edge"],
          ["quick_repay", <IconDollar key="d" />, () => setSheet("repay"), "bg-dolar-tint text-dolar"],
        ] as const).map(([k, icon, onClick, tone]) => (
          <button key={k} onClick={onClick} className="flex flex-col items-center gap-1.5 group">
            <span className={`size-14 rounded-[20px] flex items-center justify-center ${tone} shadow-[var(--shadow-soft)] group-active:scale-95 transition-transform [&_svg]:size-6`}>{icon}</span>
            <span className="text-[12.5px] font-semibold">{t(k)}</span>
          </button>
        ))}
      </div>

      {/* Onboarding steps when the libreta is empty */}
      {!hasPos && (
        <Card tone="butter" className="space-y-3">
          <div className="flex items-center gap-3">
            <ClayLibreta size={64} />
            <h2 className="text-[19px] font-semibold tracking-tight">{t("steps_title")}</h2>
          </div>
          {([
            ["step1", () => f.act(t("get_tbtc"), IDS.tbtc, "faucet", [v.addr(w.address!)], "token"), (s.btcBal ?? 0n) > 0n],
            ["step2", () => setSheet("backing"), hasPos],
            ["step3", () => setSheet("mandate"), !!s.mandate],
          ] as const).map(([k, run, ok], i) => (
            <button key={k} onClick={run} disabled={f.busy || !w.address}
              className="w-full flex items-center gap-3 rounded-2xl bg-card/80 px-3 py-3 text-left active:scale-[.99] transition">
              <span className={`size-8 rounded-full flex items-center justify-center font-mono text-sm ${ok ? "bg-dolar text-white" : "bg-ink text-paper"}`}>
                {ok ? <IconCheck size={16} /> : i + 1}
              </span>
              <span className="font-semibold flex-1">{t(k)}</span>
              <span className="text-ink-soft">›</span>
            </button>
          ))}
        </Card>
      )}

      {/* Mandate + guard summary */}
      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => setSheet("mandate")} className="text-left">
          <Card tone="lilac" className="h-full">
            <IconGuard className="text-renglon" />
            <p className="font-semibold mt-2">{t("mandate")}</p>
            <p className="text-[13px] text-ink-soft">
              {s.mandate ? `$${fmt(s.mandate.per_payment_cap, 0)} / $${fmt(s.mandate.daily_cap, 0)}` : t("no_mandate").split(":")[0]}
            </p>
          </Card>
        </button>
        <Card tone="sky">
          <IconBitcoin className="text-sats-edge" />
          <p className="font-semibold mt-2">{t("btc_price")}</p>
          <p className="text-[13px] text-ink-soft">
            {f.btcUsd ? money(f.btcUsd, lang).replace(/[.,]00$/, "") : "—"} · {t("updated_ago", { t: ago(s.price?.timestamp) })}
          </p>
        </Card>
      </div>

      {/* Statement */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-[19px] font-semibold tracking-tight">{t("statement")}</h2>
          {!!s.statement?.length && (
            <Button variant="ghost" size="xs" onClick={() => csv(s.statement!)}><IconDownload />{t("export_csv")}</Button>
          )}
        </div>
        <Libreta lines={s.statement ?? []} empty={t("no_moves")} />
      </div>

      <BackingSheet open={sheet === "backing"} onOpenChange={(o) => setSheet(o ? "backing" : null)} />
      <RepaySheet open={sheet === "repay"} onOpenChange={(o) => setSheet(o ? "repay" : null)} />
      <MandateSheet open={sheet === "mandate"} onOpenChange={(o) => setSheet(o ? "mandate" : null)} />
    </Screen>
  );
}

function csv(rows: NonNullable<ReturnType<typeof useFiado>["s"]["statement"]>) {
  const n = (x: bigint) => (Number(x) / 1e7).toFixed(7);
  const body = ["date,payee,amount,fee,memo", ...rows.map((l) =>
    [new Date(Number(l.timestamp) * 1000).toISOString(), l.payee, n(l.amount), n(l.fee), l.memo].join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type: "text/csv" }));
  a.download = "fiado-libreta.csv";
  a.click();
}

type SheetProps = { open: boolean; onOpenChange: (o: boolean) => void };

export function BackingSheet({ open, onOpenChange }: SheetProps) {
  const { t, lang } = useI18n();
  const w = useWallet();
  const { act, busy, M, s } = useFiado();
  const [mode, setMode] = useState<"in" | "out">("in");
  const [amt, setAmt] = useState("0.002");
  const me = w.address ? v.addr(w.address) : null;
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("backing_title")} description={t("in_wallet", { b: fmt(s.btcBal, 6, locale(lang)) })} art={<ClayCoin size={64} />}>
      <Chips value={mode} onChange={setMode} options={[{ id: "in", label: t("deposit") }, { id: "out", label: t("withdraw") }]} />
      <Field label={t("amount")} value={amt} onChange={setAmt} suffix="tBTC" inputMode="decimal" />
      <div className="grid grid-cols-[auto_1fr] gap-2">
        <Button variant="soft" disabled={busy || !me} onClick={() => act(t("get_tbtc"), IDS.tbtc, "faucet", [me!], "token")}>{t("get_tbtc")}</Button>
        <Button disabled={busy || !me} onClick={async () => {
          const ok = mode === "in"
            ? await act(t("deposit"), M.libreta, "deposit", [me!, v.i128(toUnits(amt))])
            : await act(t("withdraw"), M.libreta, "withdraw", [me!, v.i128(toUnits(amt))]);
          if (ok) onOpenChange(false);
        }}>{mode === "in" ? t("deposit") : t("withdraw")}</Button>
      </div>
    </Sheet>
  );
}

export function RepaySheet({ open, onOpenChange }: SheetProps) {
  const { t, lang } = useI18n();
  const w = useWallet();
  const { act, busy, M, s, debt } = useFiado();
  const [amt, setAmt] = useState("10");
  const me = w.address ? v.addr(w.address) : null;
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("repay_title")}
      description={`${t("debt")}: $${debt.toFixed(2)} · ${M.symbol} ${fmt(s.usdBal, 2, locale(lang))}`} art={<ClayDollar size={64} />}>
      <Field label={t("amount")} value={amt} onChange={setAmt} suffix={
        <button className="rounded-full bg-paper-2 px-2.5 py-1 text-xs" onClick={() => setAmt(debt.toFixed(7))}>{t("all")}</button>
      } inputMode="decimal" />
      <div className="grid grid-cols-[auto_1fr] gap-2">
        {M.faucet && <Button variant="soft" disabled={busy || !me} onClick={() => act(t("get_fusd"), M.stable, "faucet", [me!], "token")}>{t("get_fusd")}</Button>}
        <Button variant="dolar" className={M.faucet ? "" : "col-span-2"} disabled={busy || !me} onClick={async () => {
          if (await act(t("repay_btn"), M.libreta, "repay", [me!, me!, v.i128(toUnits(amt))])) onOpenChange(false);
        }}>{t("repay_btn")}</Button>
      </div>
    </Sheet>
  );
}

export function MandateSheet({ open, onOpenChange }: SheetProps) {
  const { t } = useI18n();
  const w = useWallet();
  const { act, busy, M, s } = useFiado();
  const [cap, setCap] = useState(s.mandate ? String(Number(s.mandate.per_payment_cap) / 1e7) : "50");
  const [day, setDay] = useState(s.mandate ? String(Number(s.mandate.daily_cap) / 1e7) : "100");
  const me = w.address ? v.addr(w.address) : null;
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("mandate")} description={t("mandate_body")} art={<ClayShield size={64} />}>
      <div className="grid grid-cols-2 gap-2">
        <Field label={t("per_payment")} value={cap} onChange={setCap} suffix="$" inputMode="decimal" />
        <Field label={t("per_day")} value={day} onChange={setDay} suffix="$" inputMode="decimal" />
      </div>
      <Label>{t("margin_hint")}</Label>
      <Button size="lg" className="w-full" disabled={busy || !me} onClick={async () => {
        if (await act(t("save_mandate"), M.libreta, "set_mandate", [me!, v.i128(toUnits(cap)), v.i128(toUnits(day))])) onOpenChange(false);
      }}>{t("save_mandate")}</Button>
    </Sheet>
  );
}
