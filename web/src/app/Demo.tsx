import { usd } from "@/lib/utils";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useI18n, locale, type Lang } from "@/lib/i18n";
import { useFiado } from "@/lib/fiado";
import { useWallet } from "@/lib/wallet";
import { IDS, fmt, toUnits, v } from "@/lib/stellar";
import { ClayCoin, ClayDollar, ClayLibreta, ClayShop, ClayShield, ClayGavel, ClayChart, ClayPiggy, IconCheck, IconArrow } from "@/brand/icons";
import { cn } from "@/lib/utils";

/** The demo shop that receives the payment (a plain testnet account we control). */
export const DEMO_SHOP = "GBVTVVRA7GJIZLDXZB3726PMMZK6KYJ6DAFIEL4EOPIAFCLXJQKMV6RL";
const DEMO_PAY = 25;

/* ------------------------------------------------------------------ copy */

const COPY = {
  es: {
    story: [
      { t: "Tienes bitcoin", b: "Lo dejas de respaldo. Sigue siendo tuyo, no lo vendes." },
      { t: "Pagas en dólares", b: "Fiado presta justo lo que pagas. La tienda recibe dólares al instante." },
      { t: "Lo anotas y repagas", b: "Queda en tu libreta. Repagas cuando quieras y recuperas tu bitcoin." },
    ],
    safe: [
      { t: "Topes que pones tú", b: "Máximo por pago y por día." },
      { t: "Si el bitcoin cae mucho", b: "Cualquiera puede saldar parte de la deuda." },
    ],
    how: "Cómo funciona",
    demo_title: "Prueba Fiado en 1 minuto",
    demo_sub: "Dinero de prueba. Nada real.",
    steps: [
      { t: "Pide bitcoin de prueba", b: "Te damos 0,01 tBTC gratis.", cta: "Pedir bitcoin" },
      { t: "Déjalo de respaldo", b: "Lo guardas en tu libreta y fijas tus topes: $50 por pago, $100 al día.", cta: "Dejar de respaldo" },
      { t: "Paga en la tienda", b: "Pagas $25 al Café Demo. Tu bitcoin no se toca.", cta: "Pagar $25" },
    ],
    done: "¡Listo!",
    receipt_shop: "La tienda recibió",
    receipt_btc: "Tu bitcoin sigue ahí",
    receipt_debt: "Debes",
    inside: "Qué pasó por dentro",
    flow: ["Tú firmas", "Libreta", "Guardián", "Oráculo", "Fondo", "Tienda"],
    flow_note: ["el pago", "revisa tus topes", "¿alcanza el respaldo?", "precio del bitcoin", "presta los dólares", "recibe $25"],
    again: "Repetir la animación",
    next: "Ahora puedes repagar, cobrar con QR o ver qué pasa si el bitcoin cae.",
    start_demo: "Probar la demo",
    start_demo_sub: "Sin registro",
    step: "Paso",
  },
  pt: {
    story: [
      { t: "Você tem bitcoin", b: "Deixa como garantia. Continua sendo seu, você não vende." },
      { t: "Paga em dólares", b: "O Fiado empresta exatamente o que você paga. A loja recebe dólares na hora." },
      { t: "Anota e quita", b: "Fica na sua caderneta. Quite quando quiser e recupere seu bitcoin." },
    ],
    safe: [
      { t: "Limites definidos por você", b: "Máximo por pagamento e por dia." },
      { t: "Se o bitcoin cair muito", b: "Qualquer pessoa pode quitar parte da dívida." },
    ],
    how: "Como funciona",
    demo_title: "Teste o Fiado em 1 minuto",
    demo_sub: "Dinheiro de teste. Nada real.",
    steps: [
      { t: "Peça bitcoin de teste", b: "Damos 0,01 tBTC grátis.", cta: "Pedir bitcoin" },
      { t: "Deixe como garantia", b: "Guarda na caderneta e define limites: $50 por pagamento, $100 por dia.", cta: "Deixar como garantia" },
      { t: "Pague na loja", b: "Você paga $25 ao Café Demo. Seu bitcoin fica intacto.", cta: "Pagar $25" },
    ],
    done: "Pronto!",
    receipt_shop: "A loja recebeu",
    receipt_btc: "Seu bitcoin continua aí",
    receipt_debt: "Você deve",
    inside: "O que aconteceu por dentro",
    flow: ["Você assina", "Caderneta", "Guardião", "Oráculo", "Fundo", "Loja"],
    flow_note: ["o pagamento", "checa seus limites", "a garantia basta?", "preço do bitcoin", "empresta os dólares", "recebe $25"],
    again: "Repetir a animação",
    next: "Agora você pode quitar, cobrar com QR ou ver o que acontece se o bitcoin cair.",
    start_demo: "Testar a demo",
    start_demo_sub: "Sem cadastro",
    step: "Passo",
  },
  en: {
    story: [
      { t: "You have bitcoin", b: "Leave it as backing. It stays yours, you don't sell it." },
      { t: "You pay in dollars", b: "Fiado lends exactly what you pay. The shop gets dollars instantly." },
      { t: "It goes on your tab", b: "Pay it back whenever you want and get your bitcoin back." },
    ],
    safe: [
      { t: "Limits you set", b: "Max per payment and per day." },
      { t: "If bitcoin drops a lot", b: "Anyone can settle part of the debt." },
    ],
    how: "How it works",
    demo_title: "Try Fiado in 1 minute",
    demo_sub: "Test money. Nothing real.",
    steps: [
      { t: "Get test bitcoin", b: "We give you 0.01 tBTC for free.", cta: "Get bitcoin" },
      { t: "Leave it as backing", b: "It goes into your tab and you set limits: $50 per payment, $100 a day.", cta: "Use as backing" },
      { t: "Pay at the shop", b: "You pay $25 to Café Demo. Your bitcoin is untouched.", cta: "Pay $25" },
    ],
    done: "Done!",
    receipt_shop: "The shop received",
    receipt_btc: "Your bitcoin is still there",
    receipt_debt: "You owe",
    inside: "What happened inside",
    flow: ["You sign", "Tab", "Guard", "Oracle", "Pool", "Shop"],
    flow_note: ["the payment", "checks your limits", "is backing enough?", "bitcoin price", "lends the dollars", "gets $25"],
    again: "Replay",
    next: "Now you can repay, get paid with a QR, or see what happens if bitcoin drops.",
    start_demo: "Try the demo",
    start_demo_sub: "No sign-up",
    step: "Step",
  },
} satisfies Record<Lang, unknown>;

export const useCopy = () => COPY[useI18n().lang];

/* ------------------------------------------------------------------ story (onboarding + sheet) */

const STORY_ART = [<ClayCoin key="c" size={150} />, <ClayShop key="s" size={150} />, <ClayLibreta key="l" size={150} />];

/** Three-slide story. Auto-advances; dots are tappable. */
export function Story({ compact }: { compact?: boolean }) {
  const c = useCopy();
  const [i, setI] = useState(0);
  useEffect(() => { const id = setInterval(() => setI((x) => (x + 1) % 3), 4200); return () => clearInterval(id); }, []);
  return (
    <div className="flex flex-col items-center text-center">
      <div className={cn("relative w-full flex items-center justify-center", compact ? "h-36" : "h-48")}>
        {STORY_ART.map((art, k) => (
          <div key={k} className={cn("absolute transition-all duration-500", k === i ? "opacity-100 scale-100 float" : "opacity-0 scale-75")}>{art}</div>
        ))}
        {i === 1 && <div className="absolute right-[14%] top-2 float" style={{ animationDelay: "-2s" }}><ClayDollar size={64} /></div>}
      </div>
      <div className="min-h-[86px] px-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] opacity-70">{i + 1} / 3</p>
        <h2 className="text-[24px] font-semibold tracking-[-0.03em] mt-1">{c.story[i].t}</h2>
        <p className="text-[15px] opacity-80 leading-snug mt-1">{c.story[i].b}</p>
      </div>
      <div className="flex gap-1.5 mt-3">
        {[0, 1, 2].map((k) => (
          <button key={k} aria-label={`${k + 1}`} onClick={() => setI(k)}
            className={cn("h-2 rounded-full transition-all", k === i ? "w-6 bg-current" : "w-2 bg-current/30")} />
        ))}
      </div>
    </div>
  );
}

export function SafetyRow() {
  const c = useCopy();
  return (
    <div className="grid grid-cols-2 gap-2">
      {[<ClayShield key="s" size={44} />, <ClayGavel key="g" size={44} />].map((art, k) => (
        <div key={k} className="flex items-center gap-2 rounded-2xl bg-card shadow-[var(--shadow-soft)] p-2.5">
          {art}
          <div className="min-w-0">
            <p className="text-[13px] font-semibold leading-tight">{c.safe[k].t}</p>
            <p className="text-[11.5px] text-ink-soft leading-tight mt-0.5">{c.safe[k].b}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ guided demo */

export function GuidedDemo() {
  const c = useCopy();
  const { lang } = useI18n();
  const w = useWallet();
  const f = useFiado();
  const { s, M, act, busy } = f;
  const me = w.address ? v.addr(w.address) : null;

  const hasBtc = (s.btcBal ?? 0n) > 0n;
  const hasBacking = (s.pos?.collateral ?? 0n) > 0n;
  const paid = (s.statement?.length ?? 0) > 0;
  const step = paid ? 3 : hasBacking ? 2 : hasBtc ? 1 : 0;

  const run = async () => {
    if (!me) return;
    if (step === 0) await act(c.steps[0].cta, IDS.tbtc, "faucet", [me], "token");
    if (step === 1) {
      const ok = await act(c.steps[1].cta, M.libreta, "deposit", [me, v.i128(s.btcBal!)]);
      if (ok && !s.mandate) await act(c.steps[1].cta, M.libreta, "set_mandate", [me, v.i128(toUnits(50)), v.i128(toUnits(100))]);
    }
    if (step === 2) {
      if (!s.mandate) await act(c.steps[1].cta, M.libreta, "set_mandate", [me, v.i128(toUnits(50)), v.i128(toUnits(100))]);
      await act(c.steps[2].cta, M.libreta, "pay", [me, v.addr(DEMO_SHOP), v.i128(toUnits(DEMO_PAY)), v.sym("cafe")]);
    }
  };

  if (step === 3) return <Receipt />;

  return (
    <div className="rounded-[28px] bg-card shadow-[var(--shadow-soft)] p-5 space-y-4">
      <div>
        <h2 className="text-[22px] font-semibold tracking-[-0.03em]">{c.demo_title}</h2>
        <p className="text-[13px] text-ink-soft">{c.demo_sub}</p>
      </div>

      {/* progress */}
      <div className="flex gap-1.5">
        {[0, 1, 2].map((k) => <i key={k} className={cn("h-1.5 flex-1 rounded-full transition-colors", k < step ? "bg-dolar" : k === step ? "bg-sats" : "bg-paper-2")} />)}
      </div>

      <div className="space-y-2">
        {c.steps.map((st, k) => {
          const done = k < step, now = k === step;
          return (
            <div key={k} className={cn("flex items-center gap-3 rounded-2xl p-3 transition-all",
              now ? "bg-sats-tint ring-2 ring-sats" : done ? "bg-dolar-tint" : "bg-paper-2 opacity-60")}>
              <div className="shrink-0">{[<ClayCoin key={0} size={52} />, <ClayLibreta key={1} size={52} />, <ClayShop key={2} size={52} />][k]}</div>
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[10.5px] uppercase tracking-wider text-ink-soft">{c.step} {k + 1}</p>
                <p className="font-semibold leading-tight">{st.t}</p>
                {now && <p className="text-[13px] text-ink-soft leading-snug mt-0.5">{st.b}</p>}
              </div>
              {done && <span className="size-7 rounded-full bg-dolar text-white flex items-center justify-center"><IconCheck size={16} /></span>}
            </div>
          );
        })}
      </div>

      {f.btcUsd > 0 && step === 1 && (
        <p className="text-center text-[13px] text-ink-soft">
          {fmt(s.btcBal, 4, locale(lang))} tBTC ≈ <b className="text-ink">${((Number(s.btcBal ?? 0n) / 1e7) * f.btcUsd).toFixed(0)}</b>
        </p>
      )}

      <Button size="lg" className="w-full" disabled={busy || !me} onClick={run}>
        {c.steps[step].cta} <IconArrow />
      </Button>
    </div>
  );
}

/* ------------------------------------------------------------------ receipt + inside flow */

function Receipt() {
  const c = useCopy();
  const { lang } = useI18n();
  const { s, debt, btcUsd } = useFiado();
  const last = s.statement?.[s.statement.length - 1];
  const L = locale(lang);
  return (
    <div className="space-y-3">
      <div className="rounded-[28px] bg-dolar-tint p-5 text-center relative overflow-hidden">
        <div className="mx-auto w-fit float"><ClayDollar size={84} /></div>
        <p className="text-[22px] font-semibold tracking-tight mt-1">{c.done}</p>
        <div className="grid grid-cols-3 gap-2 mt-4 text-left">
          <Mini label={c.receipt_shop} value={`$${fmt(last?.amount, 2, L)}`} />
          <Mini label={c.receipt_btc} value={`${fmt(s.pos?.collateral, 4, L)}`} sub="tBTC" />
          <Mini label={c.receipt_debt} value={usd(debt, lang)} sub={btcUsd ? undefined : undefined} />
        </div>
      </div>
      <InsideFlow />
      <p className="text-[13px] text-ink-soft text-center px-4">{c.next}</p>
    </div>
  );
}

function Mini({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-card/80 p-2.5">
      <p className="text-[11px] text-ink-soft leading-tight">{label}</p>
      <p className="num text-[18px] leading-tight mt-1">{value}{sub && <span className="text-[11px] font-semibold text-ink-soft ml-1">{sub}</span>}</p>
    </div>
  );
}

const FLOW_ART: ReactNode[] = [
  <span key="u" className="text-[26px]">✍️</span>,
  <ClayLibreta key="l" size={40} />, <ClayShield key="g" size={40} />, <ClayChart key="o" size={40} />,
  <ClayPiggy key="p" size={40} />, <ClayShop key="s" size={40} />,
];

/** Animated walk through the cross-contract calls of one payment. */
export function InsideFlow() {
  const c = useCopy();
  const [lit, setLit] = useState(-1);
  const play = () => {
    setLit(-1);
    FLOW_ART.forEach((_, k) => setTimeout(() => setLit(k), 350 + k * 550));
  };
  useEffect(play, []);
  return (
    <div className="rounded-[24px] bg-ink text-paper p-4">
      <div className="flex items-center justify-between mb-2">
        <p className="font-semibold">{c.inside}</p>
        <button onClick={play} className="text-[12px] text-sats font-semibold">{c.again} ↻</button>
      </div>
      <ol className="space-y-1">
        {FLOW_ART.map((art, k) => (
          <li key={k} className={cn("flex items-center gap-3 rounded-xl px-2 py-1.5 transition-all duration-300",
            k <= lit ? "opacity-100 bg-white/8" : "opacity-25")}>
            <span className="size-10 flex items-center justify-center shrink-0">{art}</span>
            <span className="font-semibold text-[14px] w-24 shrink-0">{c.flow[k]}</span>
            <span className="text-[12.5px] text-paper/70">{c.flow_note[k]}</span>
            {k <= lit && <IconCheck size={14} className="ml-auto text-dolar shrink-0" />}
          </li>
        ))}
      </ol>
    </div>
  );
}
