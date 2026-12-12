import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n, LANGS, locale } from "@/lib/i18n";
import { useFiado, ago, THEMES, type Theme, type Position } from "@/lib/fiado";
import { useWallet } from "@/lib/wallet";
import { IDS, REFLECTOR, fmt, short, v, safeRead, recentBorrowers } from "@/lib/stellar";
import { ClayGavel, ClayChart, IconGlobe, IconPalette, IconOut, IconRefresh, IconCopy } from "@/brand/icons";
import { Card, Screen, Title, Label, Chips, marginTone, cushionText } from "./kit";
import { cn, usd as fusd, pct } from "@/lib/utils";
import { toast } from "sonner";

const SWATCH: Record<Theme, [string, string, string]> = {
  cuaderno: ["#FBF7EE", "#F7931A", "#16161D"],
  noche: ["#0F1016", "#F7931A", "#F4EFE3"],
  sats: ["#FFF4E2", "#2A1600", "#F7931A"],
  menta: ["#F1F8F3", "#1FA971", "#10241A"],
};

export function More() {
  const { t, lang, setLang } = useI18n();
  const w = useWallet();
  const { theme, setTheme, M } = useFiado();
  return (
    <Screen>
      <Title>{t("more_title")}</Title>

      {w.address && (
        <Card className="flex items-center gap-3">
          <div className="size-11 rounded-full bg-sats-tint text-sats-edge flex items-center justify-center font-bold">{(w.label ?? "W")[0].toUpperCase()}</div>
          <div className="min-w-0 flex-1">
            <p className="font-semibold truncate">{w.label}</p>
            <p className="font-mono text-[12px] text-ink-soft">{short(w.address)}</p>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={() => { navigator.clipboard.writeText(w.address!); toast.success(t("copied")); }}><IconCopy size={18} /></Button>
          <Button variant="ghost" size="icon-sm" onClick={() => w.disconnect?.()}><IconOut size={18} /></Button>
        </Card>
      )}

      <Integrations />
      <Radar />
      <Price />

      <Card className="space-y-4">
        <div className="flex items-center gap-2 font-semibold"><IconGlobe size={20} />{t("language")}</div>
        <Chips value={lang} onChange={setLang} options={LANGS.map((l) => ({ id: l.id, label: l.label }))} />
        <div className="flex items-center gap-2 font-semibold pt-1"><IconPalette size={20} />{t("theme")}</div>
        <div className="grid grid-cols-4 gap-2">
          {THEMES.map((th) => (
            <button key={th} onClick={() => setTheme(th)} className="flex flex-col items-center gap-1.5">
              <span className={cn("size-14 rounded-[18px] overflow-hidden relative ring-offset-2 ring-offset-card transition", theme === th ? "ring-2 ring-ink" : "ring-1 ring-border")}
                style={{ background: SWATCH[th][0] }}>
                <span className="absolute left-2 bottom-2 size-5 rounded-full" style={{ background: SWATCH[th][1] }} />
                <span className="absolute right-2 top-2 h-1.5 w-5 rounded-full" style={{ background: SWATCH[th][2] }} />
              </span>
              <span className="text-[12px] font-semibold">{t(`theme_${th}` as const)}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card tone="ink" className="space-y-1.5 text-[13px]">
        <p className="font-semibold text-[15px] mb-1">{t("contracts")}</p>
        {([["libreta", M.libreta], ["credit_pool", M.pool], ["margin_guard", IDS.guard], ["price_oracle", IDS.oracle], ["tBTC", IDS.tbtc], ["Reflector", REFLECTOR]] as const).map(([n, id]) => (
          <a key={n} href={`https://stellar.expert/explorer/testnet/contract/${id}`} target="_blank" className="flex justify-between opacity-90 hover:opacity-100">
            <span>{n}</span><span className="font-mono opacity-70">{short(id)} ↗</span>
          </a>
        ))}
        <a href="https://github.com/jairoamayac/fiado" target="_blank" className="flex justify-between pt-1 text-sats"><span>{t("source")}</span><span>github ↗</span></a>
        <p className="opacity-60 pt-1">{lang && t("testnet_note")} · Soroban · Caatinga</p>
      </Card>
    </Screen>
  );
}

type Row = { u: string; p: Position; h: number };

function Radar() {
  const { t, lang } = useI18n();
  const w = useWallet();
  const { M, act, busy, s } = useFiado();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [scan, setScan] = useState(false);
  const load = async () => {
    setScan(true);
    try {
      const out: Row[] = [];
      for (const u of await recentBorrowers(M.libreta)) {
        const p = await safeRead<Position>(M.libreta, "position", [v.addr(u)]);
        if (!p || p.debt <= 0n) continue;
        const h = await safeRead<bigint>(M.libreta, "health", [v.addr(u)]);
        out.push({ u, p, h: Number(h ?? 0n) / 100 });
      }
      setRows(out.sort((a, b) => a.h - b.h));
    } finally { setScan(false); }
  };
  useEffect(() => { load(); }, [M.libreta, s.price?.price]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Card className="space-y-3">
      <div className="flex items-start gap-3">
        <ClayGavel size={64} />
        <div className="flex-1">
          <div className="flex items-center justify-between">
            <h2 className="text-[19px] font-semibold tracking-tight">{t("radar_title")}</h2>
            <Button variant="ghost" size="icon-sm" disabled={scan} onClick={load}><IconRefresh size={18} className={scan ? "animate-spin" : ""} /></Button>
          </div>
        </div>
      </div>
      {rows?.length ? rows.map(({ u, p, h }) => (
        <div key={u} className={cn("flex items-center gap-3 rounded-2xl px-3 py-2.5", h < 120 ? "bg-margen-tint" : "bg-paper-2")}>
          <div className="flex-1 min-w-0">
            <p className="font-mono text-[13px]">{short(u)}</p>
            <p className="text-[12px] text-ink-soft">{fmt(p.collateral, 5, locale(lang))} tBTC · ${fmt(p.debt, 2, locale(lang))}</p>
          </div>
          <span className={cn("text-right leading-tight", marginTone(h))}>
            <span className="block font-semibold text-[15px]">{t(h >= 150 ? "margin_safe" : h >= 120 ? "margin_warn" : "margin_risk")}</span>
            {h >= 120 && <span className="block text-[11px] text-ink-soft">{cushionText(h, lang)}</span>}
          </span>
          {h < 120 && (
            <Button variant="destructive" size="xs" disabled={busy || !w.address}
              onClick={() => act(t("collect_half"), M.libreta, "liquidate", [v.addr(w.address!), v.addr(u), v.i128(p.debt / 2n)])}>{t("collect_half")}</Button>
          )}
        </div>
      )) : <p className="font-hand text-[22px] text-ink-soft">{rows ? t("radar_empty") : "…"}</p>}
    </Card>
  );
}

function Price() {
  const { t, lang } = useI18n();
  const { s, btcUsd } = useFiado();
  const refl = s.refl ? Number(s.refl.price) / 1e14 : 0;
  const diff = refl && btcUsd ? ((btcUsd - refl) / refl) * 100 : 0;
  const usd = (n: number) => (n ? fusd(n, lang, 0) : "—");
  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-3">
        <ClayChart size={60} />
        <h2 className="text-[19px] font-semibold tracking-tight">{t("price_title")}</h2>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-sky p-2.5"><Label className="text-[11px] m-0">{t("reflector")}</Label><p className="num text-[17px]">{usd(refl)}</p><p className="text-[11px] text-ink-soft">{t("updated_ago", { t: ago(s.refl?.timestamp) })}</p></div>
        <div className="rounded-2xl bg-sats-tint p-2.5"><Label className="text-[11px] m-0">{t("our_oracle")}</Label><p className="num text-[17px]">{usd(btcUsd)}</p><p className="text-[11px] text-ink-soft">{t("updated_ago", { t: ago(s.price?.timestamp) })}</p></div>
        <div className={cn("rounded-2xl p-2.5", Math.abs(diff) < 2 ? "bg-dolar-tint" : "bg-margen-tint")}><Label className="text-[11px] m-0">{t("diff")}</Label><p className="num text-[17px]">{pct(diff, lang, 1)}</p><p className="text-[11px] text-ink-soft">{Math.abs(diff) < 2 ? t("in_sync") : t("crash_demo")}</p></div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ integrations */
const INT = {
  es: { title: "Integraciones", items: [
    ["reflector", "Reflector", "Precio real del bitcoin", "En cadena"],
    ["blend", "Blend", "Lo que el fondo no presta rinde aquí", "En cadena"],
    ["etherfuse", "Etherfuse", "Tasas de bonos CETES · TESOURO · USTRY", "En cadena"],
    ["truway", "Truway", "Contabilidad: libro diario y Proof of Spend", "Exportación"],
  ] },
  pt: { title: "Integrações", items: [
    ["reflector", "Reflector", "Preço real do bitcoin", "On-chain"],
    ["blend", "Blend", "O que o fundo não empresta rende aqui", "On-chain"],
    ["etherfuse", "Etherfuse", "Taxas de títulos CETES · TESOURO · USTRY", "On-chain"],
    ["truway", "Truway", "Contabilidade: livro diário e Proof of Spend", "Exportação"],
  ] },
  en: { title: "Integrations", items: [
    ["reflector", "Reflector", "Real bitcoin price", "On-chain"],
    ["blend", "Blend", "What the pool doesn't lend earns here", "On-chain"],
    ["etherfuse", "Etherfuse", "Bond yields CETES · TESOURO · USTRY", "On-chain"],
    ["truway", "Truway", "Accounting: journal and Proof of Spend", "Export"],
  ] },
} as const;
const LOGO: Record<string, string> = { reflector: "/brand/chart.webp", blend: "/brand/blend.svg", etherfuse: "/brand/etherfuse.svg", truway: "/brand/truway.svg" };

function Integrations() {
  const { lang } = useI18n();
  const c = INT[lang as keyof typeof INT] ?? INT.es;
  return (
    <Card className="space-y-2.5">
      <p className="font-semibold text-[17px]">{c.title}</p>
      {c.items.map(([id, name, what, how]) => (
        <div key={id} className="flex items-center gap-3 rounded-2xl bg-paper-2 px-3 py-2.5">
          <img src={LOGO[id]} alt="" className="size-9 rounded-xl bg-white p-1.5 object-contain" />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-[15px]">{name}</p>
            <p className="text-[12px] text-ink-soft">{what}</p>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wide text-dolar">{how}</span>
        </div>
      ))}
    </Card>
  );
}
