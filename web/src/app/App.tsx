import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { useI18n, LANGS } from "@/lib/i18n";
import { useWallet } from "@/lib/wallet";
import { useFiado } from "@/lib/fiado";
import { MARKETS, SHOWN } from "@/lib/stellar";
import { Wordmark } from "@/brand/Logo";
import { IconArrow, IconHome, IconPay, IconCollect, IconSave, IconMore, IconMail, IconWallet } from "@/brand/icons";
import { cn } from "@/lib/utils";
import { Home } from "./Home";
import { Pay, Collect, Save } from "./Money";
import { More } from "./More";
import { Story, SafetyRow, InsideFlow, useCopy } from "./Demo";
import { Sheet } from "./kit";

export type Tab = "home" | "pay" | "collect" | "save" | "more";
const q = new URLSearchParams(location.search);

export default function App() {
  const w = useWallet();
  const [tab, setTab] = useState<Tab>(q.get("to") ? "pay" : "home");
  const [guest, setGuest] = useState(false);
  const signedIn = !!w.address || guest;

  return (
    <Phone>
      <Toaster />
      {!signedIn ? <Onboarding onGuest={() => setGuest(true)} /> : (
        <>
          <TopBar tab={tab} />
          <main className="flex-1 overflow-y-auto overscroll-contain">
            {tab === "home" && <Home go={setTab} />}
            {tab === "pay" && <Pay />}
            {tab === "collect" && <Collect />}
            {tab === "save" && <Save />}
            {tab === "more" && <More />}
          </main>
          <BottomNav tab={tab} setTab={setTab} />
        </>
      )}
    </Phone>
  );
}

/** On desktop the app lives in a phone frame; on phones it is full-screen. */
function Phone({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh w-full flex items-center justify-center sm:py-8 bg-[radial-gradient(1200px_600px_at_20%_-10%,var(--sats-tint),transparent),radial-gradient(900px_500px_at_110%_110%,var(--renglon-tint),transparent)]">
      <div className="relative flex flex-col w-full h-dvh sm:h-[860px] sm:max-h-[calc(100dvh-4rem)] sm:w-[400px] bg-paper overflow-hidden sm:rounded-[48px] sm:border-[10px] sm:border-[#16161d] sm:shadow-[0_30px_80px_rgba(22,22,29,.35)]">
        <div className="hidden sm:block absolute top-2 left-1/2 -translate-x-1/2 h-6 w-28 rounded-full bg-[#16161d] z-50" />
        {children}
      </div>
    </div>
  );
}

function TopBar({ tab }: { tab: Tab }) {
  const { t, lang } = useI18n();
  const { mk, setMk } = useFiado();
  const c = useCopy();
  const NOTE = {
    fusd: { es: "fUSD: dólar de prueba creado por Fiado. Sin respaldo, solo para la demo.", pt: "fUSD: dólar de teste criado pelo Fiado. Sem lastro, só para a demo.", en: "fUSD: test dollar minted by Fiado. Unbacked, demo only." },
    usdc: { es: "USDC: emitido por Circle, no por nosotros (versión testnet).", pt: "USDC: emitido pela Circle, não por nós (versão testnet).", en: "USDC: issued by Circle, not by us (testnet version)." },
    blend: { es: "USDC de testnet de Blend, no nuestro. Lo que el fondo no presta rinde en Blend.", pt: "USDC de testnet da Blend, não nosso. O que o fundo não empresta rende na Blend.", en: "Blend's testnet USDC, not ours. What the pool doesn't lend earns in Blend." },
  } as const;
  const [how, setHow] = useState(false);
  return (
    <header className="shrink-0 flex flex-wrap items-center justify-between px-5 pt-[max(env(safe-area-inset-top),14px)] sm:pt-10 pb-2">
      <Wordmark />
      <div className="flex items-center gap-2">
      <button onClick={() => setHow(true)} aria-label="?" className="size-9 rounded-full bg-card shadow-[var(--shadow-soft)] font-bold text-ink-soft">?</button>
      <div className="flex rounded-full bg-card shadow-[var(--shadow-soft)] p-1" aria-label={t("market")}>
        {SHOWN.map((k) => (
          <button key={k} onClick={() => setMk(k)}
            className={cn("h-7 px-3 rounded-full text-[12px] font-bold font-mono transition-colors", k === mk ? "bg-ink text-paper" : "text-ink-soft")}>
            {MARKETS[k].symbol}
          </button>
        ))}
      </div>
      </div>
      {(tab === "home" || tab === "save") && <p className="basis-full mt-2 text-[12px] text-ink-soft">
        <span className={cn("inline-block mr-1.5 px-1.5 rounded font-bold text-[10px] align-middle", mk === "fusd" ? "bg-sats-tint text-sats-edge" : "bg-dolar-tint text-ink")}>{mk === "fusd" ? (lang === "en" ? "OURS" : lang === "pt" ? "NOSSO" : "NUESTRO") : (lang === "en" ? "EXTERNAL" : "EXTERNO")}</span>
        {NOTE[mk][lang as "es" | "pt" | "en"] ?? NOTE[mk].es}
      </p>}
      <Sheet open={how} onOpenChange={setHow} title={c.how}>
        <Story compact />
        <SafetyRow />
        <InsideFlow />
      </Sheet>
    </header>
  );
}

function BottomNav({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const { t } = useI18n();
  const items: [Tab, ReactNode, Parameters<typeof t>[0]][] = [
    ["home", <IconHome />, "tab_home"], ["pay", <IconPay />, "tab_pay"], ["collect", <IconCollect />, "tab_collect"],
    ["save", <IconSave />, "tab_save"], ["more", <IconMore />, "tab_more"],
  ];
  return (
    <nav className="absolute left-4 right-4 bottom-[max(env(safe-area-inset-bottom),16px)] z-40 h-[66px] rounded-full bg-nav text-nav-ink shadow-[var(--shadow-nav)] flex items-center px-1.5 gap-1">
      {items.map(([id, icon, label]) => {
        const on = id === tab;
        return (
          <button key={id} onClick={() => setTab(id)} aria-label={t(label)}
            aria-current={on ? "page" : undefined}
            className={cn("h-[52px] min-w-0 rounded-full flex items-center justify-center transition-all duration-300",
              on ? "flex-[1.9] gap-1.5 bg-sats text-[#1a0d00] font-semibold text-[14px] [&_svg]:size-[22px]"
                 : "flex-1 flex-col gap-0.5 opacity-80 hover:opacity-100 [&_svg]:size-[20px]")}>
            {icon}<span className={cn("truncate", !on && "text-[10px] font-medium leading-none")}>{t(label)}</span>
          </button>
        );
      })}
    </nav>
  );
}

function Onboarding({ onGuest }: { onGuest: () => void }) {
  const { t, lang, setLang } = useI18n();
  const w = useWallet();
  const c = useCopy();
  return (
    <div className="relative flex-1 flex flex-col overflow-hidden" style={{ background: "linear-gradient(170deg, var(--hero-from) 0%, var(--hero-to) 62%, var(--sats-edge) 100%)" }}>
      <div className="flex items-center justify-between px-6 pt-[max(env(safe-area-inset-top),18px)] sm:pt-11">
        <Wordmark />
        <div className="flex rounded-full bg-white/25 p-0.5">
          {LANGS.map((l) => (
            <button key={l.id} onClick={() => setLang(l.id)}
              className={cn("h-7 w-9 rounded-full text-[11px] font-bold font-mono", l.id === lang ? "bg-ink text-paper" : "text-hero-ink")}>{l.flag}</button>
          ))}
        </div>
      </div>

      {/* The story, in 3 slides */}
      <div className="relative flex-1 flex flex-col justify-center px-6 text-hero-ink">
        <div className="absolute left-1/2 top-1/3 -translate-x-1/2 -translate-y-1/2 size-64 rounded-full bg-white/30 blur-3xl" />
        <div className="relative"><Story /></div>
      </div>

      <div className="relative rounded-t-[34px] bg-paper px-6 pt-6 pb-[max(env(safe-area-inset-bottom),24px)] space-y-3 shadow-[0_-10px_30px_rgba(42,22,0,.15)]">
        <SafetyRow />
        <Button size="lg" className="w-full !h-16 flex-col !gap-0" onClick={w.startDemo}>
          <span className="flex items-center gap-2">{c.start_demo} <IconArrow /></span>
          <span className="text-[12px] font-medium opacity-70">{c.start_demo_sub} · {t("testnet_note")}</span>
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" disabled={!w.ready || w.creating} onClick={w.loginPrivy}><IconMail size={16} />{w.creating ? t("creating_wallet") : "Email / Google"}</Button>
          <Button variant="outline" size="sm" onClick={() => w.connectKit().catch(() => {})}><IconWallet size={16} />{t("login_wallet")}</Button>
        </div>
        <button onClick={onGuest} className="w-full text-center text-[13px] text-ink-soft">{t("explore")} →</button>
      </div>
    </div>
  );
}
