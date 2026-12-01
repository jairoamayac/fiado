import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { useI18n, LANGS } from "@/lib/i18n";
import { useWallet } from "@/lib/wallet";
import { useFiado } from "@/lib/fiado";
import { MARKETS, type MarketId } from "@/lib/stellar";
import { Wordmark } from "@/brand/Logo";
import { ClayCoin, ClayDollar, ClayLibreta, IconHome, IconPay, IconCollect, IconSave, IconMore, IconMail, IconWallet } from "@/brand/icons";
import { cn } from "@/lib/utils";
import { Home } from "./Home";
import { Pay, Collect, Save } from "./Money";
import { More } from "./More";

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
          <TopBar />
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

function TopBar() {
  const { t } = useI18n();
  const { mk, setMk } = useFiado();
  return (
    <header className="shrink-0 flex items-center justify-between px-5 pt-[max(env(safe-area-inset-top),14px)] sm:pt-10 pb-2">
      <Wordmark />
      <div className="flex rounded-full bg-card shadow-[var(--shadow-soft)] p-1" aria-label={t("market")}>
        {(Object.keys(MARKETS) as MarketId[]).map((k) => (
          <button key={k} onClick={() => setMk(k)}
            className={cn("h-7 px-3 rounded-full text-[12px] font-bold font-mono transition-colors", k === mk ? "bg-ink text-paper" : "text-ink-soft")}>
            {MARKETS[k].symbol}
          </button>
        ))}
      </div>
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
            className={cn("h-[52px] rounded-full flex items-center justify-center gap-1.5 transition-all duration-300 [&_svg]:size-[22px]",
              on ? "flex-[2.2] bg-sats text-[#1a0d00] font-semibold text-[14px]" : "flex-1 opacity-75 hover:opacity-100")}>
            {icon}{on && <span className="truncate">{t(label)}</span>}
          </button>
        );
      })}
    </nav>
  );
}

function Onboarding({ onGuest }: { onGuest: () => void }) {
  const { t, lang, setLang } = useI18n();
  const w = useWallet();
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

      {/* Hero: the libreta floating with a bitcoin and a dollar */}
      <div className="relative flex-1 min-h-[260px]">
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-64 rounded-full bg-white/30 blur-3xl" />
        <div className="absolute left-1/2 top-[52%] -translate-x-1/2 -translate-y-1/2 float"><ClayLibreta size={190} /></div>
        <div className="absolute left-[12%] top-[16%] float" style={{ animationDelay: "-1.5s", ["--r" as string]: "-12deg" }}><ClayCoin size={92} /></div>
        <div className="absolute right-[10%] bottom-[10%] float" style={{ animationDelay: "-3s", ["--r" as string]: "10deg" }}><ClayDollar size={84} /></div>
      </div>

      <div className="relative rounded-t-[34px] bg-paper px-6 pt-7 pb-[max(env(safe-area-inset-bottom),24px)] space-y-4 shadow-[0_-10px_30px_rgba(42,22,0,.15)]">
        <span className="inline-flex h-7 items-center rounded-full bg-sats-tint px-3 font-mono text-[11px] font-semibold text-sats-edge">{t("testnet_note")}</span>
        <h1 className="text-[32px] font-semibold leading-[1.05] tracking-[-0.04em] whitespace-pre-line">{t("onboard_title")}</h1>
        <p className="text-ink-soft text-[15px] leading-snug">{t("onboard_body")}</p>
        <Button size="lg" className="w-full" disabled={!w.ready || w.creating} onClick={w.loginPrivy}>
          <IconMail />{w.creating ? t("creating_wallet") : t("login_email")}
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => w.connectKit().catch(() => {})}><IconWallet />{t("login_wallet")}</Button>
          <Button variant="ghost" onClick={onGuest}>{t("explore")} →</Button>
        </div>
      </div>
    </div>
  );
}
