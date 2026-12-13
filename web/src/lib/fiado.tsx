import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useWallet } from "./wallet";
import { useI18n } from "./i18n";
import {
  IDS, MARKETS, REFLECTOR, safeRead, write, friendbot, accountExists, humanize, v,
  type MarketId, type Market,
} from "./stellar";

export type Position = { collateral: bigint; debt: bigint };
export type Mandate = { per_payment_cap: bigint; daily_cap: bigint };
export type Line = { payee: string; amount: bigint; fee: bigint; memo: string; timestamp: bigint };
export type PriceData = { price: bigint; timestamp: bigint };
export type Params = { min_ratio_bps: bigint; liq_ratio_bps: bigint; max_age_secs: bigint };

export type Snapshot = {
  price?: PriceData | null; refl?: PriceData | null; params?: Params | null;
  assets?: bigint | null; out?: bigint | null;
  pos?: Position | null; health?: bigint | null; mandate?: Mandate | null; statement?: Line[] | null;
  btcBal?: bigint | null; usdBal?: bigint | null; shares?: bigint | null;
};

export type Theme = "cuaderno" | "noche" | "sats" | "menta";
export const THEMES: Theme[] = ["cuaderno", "noche", "sats", "menta"];

type Ctx = {
  mk: MarketId; M: Market; setMk: (m: MarketId) => void;
  s: Snapshot; loading: boolean; busy: boolean; refresh: () => void;
  act: (label: string, contract: string, fn: string, args: ReturnType<typeof v.addr>[], ctx?: string) => Promise<boolean>;
  theme: Theme; setTheme: (t: Theme) => void;
  // derived
  btcUsd: number; collUsd: number; debt: number; maxDebt: number; room: number; hp: number | null;
};

const C = createContext<Ctx>(null!);
export const useFiado = () => useContext(C);

export function FiadoProvider({ children }: { children: ReactNode }) {
  const w = useWallet();
  const { t, lang } = useI18n();
  const q = new URLSearchParams(location.search);
  const [mk, setMk] = useState<MarketId>((["usdc", "blend"].includes(q.get("m") ?? "") ? q.get("m") : "fusd") as MarketId);
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem("fiado.theme") as Theme) || "cuaderno");
  const [s, setS] = useState<Snapshot>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((x) => x + 1), []);
  const M = MARKETS[mk];

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("fiado.theme", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute("content", getComputedStyle(document.documentElement).getPropertyValue("--paper").trim());
  }, [theme]);

  useEffect(() => {
    let live = true;
    (async () => {
      const me = w.address;
      const [price, params, assets, out, refl] = await Promise.all([
        safeRead<PriceData>(IDS.oracle, "lastprice"), safeRead<Params>(IDS.guard, "params"),
        safeRead<bigint>(M.pool, "total_assets"), safeRead<bigint>(M.pool, "outstanding"),
        safeRead<PriceData>(REFLECTOR, "lastprice", [v.other("BTC")]),
      ]);
      let mine: Partial<Snapshot> = {};
      if (me) {
        const a = v.addr(me);
        const [pos, health, mandate, statement, btcBal, usdBal, shares] = await Promise.all([
          safeRead<Position>(M.libreta, "position", [a], me), safeRead<bigint>(M.libreta, "health", [a], me),
          safeRead<Mandate>(M.libreta, "mandate", [a], me), safeRead<Line[]>(M.libreta, "statement", [a], me),
          safeRead<bigint>(IDS.tbtc, "balance", [a], me), safeRead<bigint>(M.stable, "balance", [a], me),
          safeRead<bigint>(M.pool, "shares", [a], me),
        ]);
        mine = { pos, health, mandate, statement, btcBal, usdBal, shares };
      }
      if (live) { setS({ price, params, assets, out, refl, ...mine }); setLoading(false); }
    })();
    return () => { live = false; };
  }, [w.address, mk, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { const id = setInterval(refresh, 20000); return () => clearInterval(id); }, [refresh]);

  const act: Ctx["act"] = useCallback(async (label, contract, fn, args, ctx) => {
    if (!w.address || !w.sign) { toast.error(t("connect_first")); return false; }
    setBusy(true);
    const id = toast.loading(`${label} · ${t("working")}`);
    try {
      if (!(await accountExists(w.address))) { toast.loading(t("funding"), { id }); await friendbot(w.address); }
      const hash = await write(w.sign, w.address, contract, fn, args);
      toast.success(`${label} · ${t("done")}`, {
        id, action: { label: t("view_tx"), onClick: () => window.open(`https://stellar.expert/explorer/testnet/tx/${hash}`, "_blank") },
      });
      return true;
    } catch (e) {
      toast.error(label, { id, description: humanize(e, ctx, lang) });
      return false;
    } finally { setBusy(false); refresh(); }
  }, [w.address, w.sign, t, refresh]);

  const btcUsd = s.price ? Number(s.price.price) / 1e7 : 0;
  const collUsd = s.pos ? (Number(s.pos.collateral) / 1e7) * btcUsd : 0;
  const debt = s.pos ? Number(s.pos.debt) / 1e7 : 0;
  const maxDebt = collUsd / 1.5;
  const room = Math.max(maxDebt - debt, 0);
  const hp = s.pos && s.pos.debt > 0n && s.health != null ? Number(s.health) / 100 : null;

  return (
    <C.Provider value={{ mk, M, setMk, s, loading, busy, refresh, act, theme, setTheme, btcUsd, collUsd, debt, maxDebt, room, hp }}>
      {children}
    </C.Provider>
  );
}

export const ago = (ts?: bigint | number | null) => {
  if (ts == null) return "";
  const sec = Math.max(0, Math.floor(Date.now() / 1000 - Number(ts)));
  return sec < 60 ? `${sec} s` : sec < 3600 ? `${Math.floor(sec / 60)} min` : `${Math.floor(sec / 3600)} h`;
};
