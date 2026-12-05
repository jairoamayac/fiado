import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useI18n, locale } from "@/lib/i18n";
import { useFiado } from "@/lib/fiado";
import { useWallet } from "@/lib/wallet";
import { fmt, short, toUnits, v, safeRead, IDS, BLEND_POOL, BLEND_USDC } from "@/lib/stellar";
import { ClayShop, ClayPiggy, IconCopy, IconGuard, IconArrow } from "@/brand/icons";
import { LogoMark } from "@/brand/Logo";
import { Card, Screen, Title, Field, Label, Chips, Stat } from "./kit";
import { MandateSheet } from "./Home";
import { cn } from "@/lib/utils";

const q = new URLSearchParams(location.search);
const MEMOS = {
  es: ["mercado", "almuerzo", "arriendo", "transporte", "farmacia"],
  pt: ["mercado", "almoco", "aluguel", "transporte", "farmacia"],
  en: ["groceries", "lunch", "rent", "transport", "pharmacy"],
} as const;

export function Pay() {
  const { t, lang } = useI18n();
  const w = useWallet();
  const f = useFiado();
  const [to, setTo] = useState(q.get("to") ?? "");
  const [amt, setAmt] = useState(q.get("amt") ?? "25");
  const [memo, setMemo] = useState(q.get("memo") ?? "mercado");
  const n = Number(amt.replace(",", ".")) || 0;
  const fee = n * 0.005;
  const after = f.collUsd > 0 ? (f.collUsd / (f.debt + n + fee)) * 100 : 0;
  const ok = after >= 150;
  const cap = f.s.mandate ? Number(f.s.mandate.per_payment_cap) / 1e7 : null;
  const overCap = cap !== null && n > cap;
  const fromQr = !!q.get("to");

  return (
    <Screen>
      <Title>{t("pay_title")}</Title>

      {fromQr && (
        <Card tone="sky" className="flex items-center gap-3">
          <ClayShop size={52} />
          <div className="text-[14px]"><b>{short(q.get("to"))}</b> · {q.get("memo")}<br /><span className="text-ink-soft">QR</span></div>
        </Card>
      )}

      {/* Big amount */}
      <div className="text-center py-3">
        <div className="inline-flex items-start justify-center">
          <span className="num text-[34px] mt-2 text-ink-soft">$</span>
          <input value={amt} onChange={(e) => setAmt(e.target.value)} inputMode="decimal"
            className="num bg-transparent outline-none text-center text-[72px] leading-none w-[5ch] caret-sats" />
        </div>
        <div className="flex justify-center gap-2 mt-2">
          {[10, 25, 50].map((x) => (
            <button key={x} onClick={() => setAmt(String(x))}
              className={cn("h-8 px-3.5 rounded-full text-[13px] font-semibold", Number(amt) === x ? "bg-ink text-paper" : "bg-card shadow-[var(--shadow-soft)]")}>${x}</button>
          ))}
        </div>
      </div>

      <Field label={t("pay_to")} value={to} onChange={setTo} placeholder={t("pay_to_ph")} mono />

      <div>
        <Field label={t("memo")} value={memo} onChange={setMemo} placeholder={t("memo_ph")} />
        <div className="flex gap-1.5 mt-2 overflow-x-auto pb-1 -mx-1 px-1">
          {MEMOS[lang].map((m) => (
            <button key={m} onClick={() => setMemo(m)}
              className={cn("shrink-0 h-8 px-3 rounded-full text-[13px] font-hand text-[19px] leading-none", memo === m ? "bg-butter ring-1 ring-sats" : "bg-paper-2")}>{m}</button>
          ))}
        </div>
      </div>

      {/* Preview: what the contracts will check */}
      <Card className="space-y-2.5">
        <Row k={t("fee_line")} v={`$${fee.toFixed(2)}`} />
        <Row k={t("per_payment")} v={cap === null ? "—" : `$${cap}`} bad={overCap} />
        <Row k={t("margin")} v={f.collUsd ? `${after.toFixed(0)} %` : "—"} bad={!!f.collUsd && !ok} good={!!f.collUsd && ok} />
        <div className="h-2 rounded-full bg-paper-2 overflow-hidden relative">
          <div className={cn("h-full rounded-full transition-all", ok ? "bg-dolar" : after >= 120 ? "bg-sats" : "bg-margen")} style={{ width: `${Math.min(after / 3, 100)}%` }} />
          <i className="absolute top-0 bottom-0 w-px bg-ink/50" style={{ left: "50%" }} />
        </div>
        {!!f.collUsd && !ok && <p className="text-[13px] text-margen flex gap-1.5 items-center"><IconGuard size={16} />{t("guard_no")}</p>}
        {!f.s.mandate && <MandateSheetLink />}
      </Card>

      <Button size="lg" className="w-full" disabled={f.busy || !w.address || !to.startsWith("G") || n <= 0}
        onClick={() => f.act(t("pay_btn", { a: `$${n}` }), f.M.libreta, "pay",
          [v.addr(w.address!), v.addr(to.trim()), v.i128(toUnits(amt.replace(",", "."))), v.sym((memo || "pago").replace(/[^A-Za-z0-9_]/g, "_").slice(0, 32))])}>
        {t("pay_btn", { a: n.toLocaleString(locale(lang), { style: "currency", currency: "USD" }) })} <IconArrow />
      </Button>
    </Screen>
  );
}

function MandateSheetLink() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="w-full text-left text-[13px] text-renglon font-semibold">{t("no_mandate")} ›</button>
      <MandateSheet open={open} onOpenChange={setOpen} />
    </>
  );
}

function Row({ k, v: val, bad, good }: { k: string; v: string; bad?: boolean; good?: boolean }) {
  return (
    <div className="flex items-center justify-between text-[14px]">
      <span className="text-ink-soft">{k}</span>
      <span className={cn("font-mono font-medium", bad && "text-margen", good && "text-dolar")}>{val}</span>
    </div>
  );
}

export function Collect() {
  const { t, lang } = useI18n();
  const w = useWallet();
  const { mk, M, s } = useFiado();
  const [to, setTo] = useState(w.address ?? "");
  const [amt, setAmt] = useState("12");
  const [memo, setMemo] = useState("tienda");
  const [got, setGot] = useState<bigint | null>(null);
  useEffect(() => { if (w.address) setTo(w.address); }, [w.address]);
  useEffect(() => { if (to.startsWith("G") && to.length === 56) safeRead<bigint>(M.stable, "balance", [v.addr(to)]).then(setGot); }, [to, M.stable, s]);
  const url = `${location.origin}${location.pathname}?to=${to}&amt=${amt}&memo=${encodeURIComponent(memo)}&m=${mk}`;
  const valid = to.startsWith("G") && to.length === 56;

  return (
    <Screen>
      <Title art={<ClayShop size={92} />}>{t("collect_title")}</Title>

      {valid && (
        <div className="relative rounded-[28px] bg-ink text-paper p-5 shadow-[var(--shadow-nav)]">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] opacity-70">{short(to)}</span>
            <LogoMark size={26} />
          </div>
          <div className="mt-4 mx-auto w-fit rounded-[22px] bg-[#fbf7ee] p-4">
            <QRCodeSVG value={url} size={188} bgColor="#fbf7ee" fgColor="#16161d" level="M"
              imageSettings={{ src: "data:image/svg+xml;utf8," + encodeURIComponent(qrLogo), height: 38, width: 38, excavate: true }} />
          </div>
          <p className="text-center mt-4">
            <span className="num text-[40px]">${amt}</span>
            <span className="block font-hand text-[24px] text-sats">{memo}</span>
          </p>
          <Button variant="soft" size="sm" className="w-full mt-3 !bg-white/10 !text-paper !shadow-none"
            onClick={() => { navigator.clipboard.writeText(url); toast.success(t("copied")); }}>
            <IconCopy size={16} />{t("copy_link")}
          </Button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Field label={t("amount")} value={amt} onChange={setAmt} suffix="$" inputMode="decimal" />
        <Field label={t("memo")} value={memo} onChange={setMemo} />
      </div>
      <Field label={t("your_address")} value={to} onChange={setTo} mono />
      {valid && (
        <Card tone="mint" className="flex items-center justify-between">
          <Label className="text-ink">{t("received")}</Label>
          <span className="num text-[20px]">{fmt(got, 2, locale(lang))} <span className="text-[12px] font-semibold opacity-60">{M.symbol}</span></span>
        </Card>
      )}
    </Screen>
  );
}

const qrLogo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect x="2" y="2" width="44" height="44" rx="13" fill="#F7931A"/><path d="M19.5 17h12M19.5 23h12M19.5 29h7" stroke="#2A1600" stroke-width="3" stroke-linecap="round"/><path d="M13 10v28" stroke="#FFE3B8" stroke-width="2" stroke-dasharray="2.5 3.2" stroke-linecap="round"/></svg>`;

export function Save() {
  const { t, lang } = useI18n();
  const w = useWallet();
  const { act, busy, M, s, mk } = useFiado();
  const [mode, setMode] = useState<"in" | "out">("in");
  const [amt, setAmt] = useState("100");
  const me = w.address ? v.addr(w.address) : null;
  const util = s.assets ? (Number(s.out ?? 0) / Number(s.assets)) * 100 : 0;
  const L = locale(lang);

  return (
    <Screen>
      <Title art={<ClayPiggy size={92} />}>{t("save_title")}</Title>

      <div className="grid grid-cols-2 gap-3">
        <Card tone="mint"><Stat label={t("pool_assets")} value={`$${fmt(s.assets, 0, L)}`} /></Card>
        <Card tone="peach"><Stat label={t("pool_lent")} value={`$${fmt(s.out, 2, L)}`} /></Card>
        <Card tone="sky"><Stat label={t("utilization")} value={`${util.toFixed(1)} %`} /></Card>
        <Card tone="lilac"><Stat label={t("your_shares")} value={fmt(s.shares, 2, L)} /></Card>
      </div>

      <Yields />

      <Card className="space-y-3">
        <Chips value={mode} onChange={setMode} options={[{ id: "in", label: t("deposit") }, { id: "out", label: t("withdraw") }]} />
        <Field label={mode === "in" ? `${t("amount")} · ${fmt(s.usdBal, 2, L)} ${M.symbol}` : t("your_shares")} value={amt} onChange={setAmt}
          suffix={mode === "in" ? M.symbol : <button className="rounded-full bg-paper-2 px-2.5 py-1 text-xs" onClick={() => setAmt(String(Number(s.shares ?? 0n) / 1e7))}>{t("all")}</button>} inputMode="decimal" />
        <div className="flex gap-2">
          {M.faucet && mode === "in" && <Button variant="soft" disabled={busy || !me} onClick={() => act(t("get_fusd"), M.stable, "faucet", [me!], "token")}>{t("get_fusd")}</Button>}
          <Button variant="dolar" className="flex-1" disabled={busy || !me} onClick={() =>
            mode === "in"
              ? act(t("deposit"), M.pool, "deposit", [me!, v.i128(toUnits(amt))], "pool")
              : act(t("withdraw"), M.pool, "withdraw", [me!, v.i128(toUnits(amt))], "pool")}>
            {mode === "in" ? t("deposit") : t("withdraw")}
          </Button>
        </div>
        {mk === "usdc" && <Label>{t("circle_hint")} <a className="text-renglon underline" href="https://faucet.circle.com" target="_blank">faucet.circle.com</a></Label>}
      </Card>
    </Screen>
  );
}

/* ------------------------------------------------------------------ yield integrations */

const YT = {
  es: { title: "Dónde rinden los dólares", blend: "Blend · préstamos", blend_sub: "Lo que no se presta va a Blend", invested: "invertido", etf: "Etherfuse · bonos", etf_sub: "Tasas reales en cadena (referencia)", live: "En vivo en testnet", ref: "Solo tasa: en testnet no se compran bonos" },
  pt: { title: "Onde os dólares rendem", blend: "Blend · empréstimos", blend_sub: "O que não é emprestado vai para a Blend", invested: "investido", etf: "Etherfuse · títulos", etf_sub: "Taxas reais on-chain (referência)", live: "Ao vivo na testnet", ref: "Só taxa: na testnet não se compram títulos" },
  en: { title: "Where the dollars earn", blend: "Blend · lending", blend_sub: "What isn't lent goes to Blend", invested: "invested", etf: "Etherfuse · bonds", etf_sub: "Real rates on-chain (benchmark)", live: "Live on testnet", ref: "Rate only: no bonds are bought on testnet" },
} as const;

type Reserve = { config: { util: number; r_base: number; r_one: number; r_two: number; r_three: number }; data: { b_rate: bigint; b_supply: bigint; d_rate: bigint; d_supply: bigint; ir_mod: bigint } };

/** Blend v2 supply APR from the reserve's on-chain state (Blend's own rate curve). */
function blendSupplyApr(r: Reserve, bstop: number) {
  const s7 = (n: number | bigint) => Number(n) / 1e7;
  const sup = Number(r.data.b_supply) * Number(r.data.b_rate);
  const bor = Number(r.data.d_supply) * Number(r.data.d_rate);
  if (!sup) return 0;
  const u = bor / sup, tgt = s7(r.config.util);
  let rate = s7(r.config.r_base);
  if (u <= tgt) rate += s7(r.config.r_one) * (u / tgt);
  else if (u <= 0.95) rate += s7(r.config.r_one) + s7(r.config.r_two) * ((u - tgt) / (0.95 - tgt));
  else rate += s7(r.config.r_one) + s7(r.config.r_two) + s7(r.config.r_three) * ((u - 0.95) / 0.05);
  rate *= s7(r.data.ir_mod);
  return rate * u * (1 - s7(bstop)) * 100;
}

const BONDS = ["TESOURO", "CETES", "USTRY"];

function Yields() {
  const { lang } = useI18n();
  const { M, mk } = useFiado();
  const y = YT[lang as keyof typeof YT] ?? YT.es;
  const L = locale(lang);
  const [st, setSt] = useState<{ apr: number; inv: bigint | null; bonds: { s: string; bps: number }[] } | null>(null);
  useEffect(() => {
    (async () => {
      const [res, cfg, inv, ...bonds] = await Promise.all([
        safeRead<Reserve>(BLEND_POOL, "get_reserve", [v.addr(BLEND_USDC)]),
        safeRead<{ bstop_rate: number }>(BLEND_POOL, "get_config", []),
        mk === "blend" ? safeRead<bigint>(M.pool, "invested", []) : Promise.resolve(null),
        ...BONDS.map((b) => safeRead<{ bps: number }>(IDS.feed, "rate", [v.sym(b)])),
      ]);
      setSt({
        apr: res && cfg ? blendSupplyApr(res, cfg.bstop_rate) : 0,
        inv,
        bonds: BONDS.map((s, i) => ({ s, bps: Number(bonds[i]?.bps ?? 0) })).filter((b) => b.bps),
      });
    })();
  }, [mk, M.pool]);
  const pct = (n: number) => `${n.toLocaleString(L, { maximumFractionDigits: 2 })} %`;
  return (
    <Card className="space-y-3">
      <p className="font-semibold text-[17px]">{y.title}</p>
      <div className="rounded-2xl bg-sky p-3 flex items-center gap-3">
        <img src="/brand/blend.svg" alt="" className="size-10 rounded-xl bg-white p-1.5" />
        <div className="flex-1 min-w-0">
          <p className="font-semibold">{y.blend}</p>
          <p className="text-[12px] text-ink-soft">{y.blend_sub}{st?.inv != null ? ` · $${fmt(st.inv, 2, L)} ${y.invested}` : ""}</p>
          <p className="text-[11px] font-semibold text-dolar">● {y.live}</p>
        </div>
        <span className="num text-[20px]">{st ? pct(st.apr) : "…"}</span>
      </div>
      <div className="rounded-2xl bg-paper-2 p-3 space-y-2">
        <div className="flex items-center gap-3">
          <img src="/brand/etherfuse.svg" alt="" className="size-10 rounded-xl bg-white p-1.5" />
          <div className="flex-1"><p className="font-semibold">{y.etf}</p><p className="text-[12px] text-ink-soft">{y.etf_sub}</p></div>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          {(st?.bonds ?? []).map((b) => (
            <div key={b.s} className="rounded-xl bg-card py-2"><p className="text-[11px] font-mono text-ink-soft">{b.s}</p><p className="num text-[16px]">{pct(b.bps / 100)}</p></div>
          ))}
        </div>
        <p className="text-[11px] text-ink-soft">{y.ref}</p>
      </div>
    </Card>
  );
}
