import * as S from "@stellar/stellar-sdk";
import artifacts from "../../../caatinga.artifacts.json";

export { S };
export const NET = S.Networks.TESTNET;
export const server = new S.rpc.Server("https://soroban-testnet.stellar.org");

// Contract IDs come straight from Caatinga's artifacts: redeploy -> the app follows.
const C = artifacts.networks.testnet.contracts as Record<string, { contractId: string }>;
const id = (n: string) => C[n].contractId;
export const CIRCLE_USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
// Blend v2 testnet pool + the USDC it lends (blend-capital/blend-utils testnet.contracts.json).
export const BLEND_POOL = "CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF";
export const BLEND_USDC = "CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU";
export const REFLECTOR = "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63";
export const IDS = {
  tbtc: id("tbtc"),
  oracle: id("price_oracle"),
  guard: id("margin_guard"),
  feed: id("yield_feed"),
};
export type MarketId = "fusd" | "usdc" | "blend";
export type Market = { label: string; symbol: string; stable: string; pool: string; libreta: string; faucet: boolean };
export const MARKETS: Record<MarketId, Market> = {
  fusd: { label: "fUSD", symbol: "fUSD", stable: id("fusd"), pool: id("credit_pool"), libreta: id("libreta"), faucet: true },
  blend: { label: "USDC · Blend", symbol: "USDC", stable: BLEND_USDC, pool: id("credit_pool_blend"), libreta: id("libreta_blend"), faucet: false },
  usdc: { label: "USDC · Circle", symbol: "USDC", stable: CIRCLE_USDC, pool: id("credit_pool_usdc"), libreta: id("libreta_usdc"), faucet: false },
};

/** Markets shown in the switch. Circle's USDC market stays deployed (same code) but its pool is unfunded. */
export const SHOWN: MarketId[] = ["fusd", "blend"];

const READER = "GAI5EMWHRORZSZTKQKPFPEBDEMEI2S546SYCWCQTCH4MKK2SWYDVGYCR"; // only used to simulate reads

export const D = 10_000_000n;
export const toUnits = (s: string | number): bigint => {
  const [i, f = ""] = String(s).trim().split(".");
  return BigInt(i || 0) * D + BigInt((f + "0000000").slice(0, 7));
};
export const fmt = (n: bigint | number | null | undefined, d = 2, loc = "es") => (Number(n ?? 0) / 1e7).toLocaleString(loc, { maximumFractionDigits: d });
export const short = (a?: string | null) => (a ? `${a.slice(0, 5)}…${a.slice(-4)}` : "");
export const v = {
  addr: (a: string) => S.nativeToScVal(a, { type: "address" }),
  i128: (n: bigint | number) => S.nativeToScVal(BigInt(n), { type: "i128" }),
  sym: (s: string) => S.nativeToScVal(s, { type: "symbol" }),
  u32: (n: number) => S.nativeToScVal(n, { type: "u32" }),
  other: (s: string) => S.xdr.ScVal.scvVec([S.xdr.ScVal.scvSymbol("Other"), S.xdr.ScVal.scvSymbol(s)]),
};

type Arg = ReturnType<typeof S.nativeToScVal>;
export type Signer = (tx: S.Transaction) => Promise<S.Transaction>;
const op = (contract: string, fn: string, args: Arg[]) => new S.Contract(contract).call(fn, ...args);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function read<R = any>(contract: string, fn: string, args: Arg[] = [], from?: string | null): Promise<R> {
  const tx = new S.TransactionBuilder(new S.Account(from || READER, "0"), { fee: "100", networkPassphrase: NET })
    .addOperation(op(contract, fn, args)).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (S.rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return S.scValToNative(sim.result!.retval) as R;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const safeRead = <R = any>(...a: Parameters<typeof read>) => read<R>(...a).catch(() => null);

// signer: async (tx: Transaction) => Transaction (signed)
export async function write(signer: Signer, from: string, contract: string, fn: string, args: Arg[]): Promise<string> {
  const acct = await server.getAccount(from);
  let tx: S.Transaction = new S.TransactionBuilder(acct, { fee: "1000000", networkPassphrase: NET })
    .addOperation(op(contract, fn, args)).setTimeout(120).build();
  tx = await server.prepareTransaction(tx);
  const signed = await signer(tx);
  const sent = await server.sendTransaction(signed);
  if (sent.status === "ERROR") throw new Error("La red rechazó la transacción");
  for (let i = 0; i < 40; i++) {
    const r = await server.getTransaction(sent.hash);
    if (r.status === "SUCCESS") return sent.hash;
    if (r.status === "FAILED") throw new Error("La transacción falló on-chain");
    await new Promise((ok) => setTimeout(ok, 1000));
  }
  throw new Error("Tiempo de espera agotado");
}

export async function friendbot(addr: string) {
  const r = await fetch(`https://friendbot.stellar.org/?addr=${addr}`);
  if (!r.ok && r.status !== 400) throw new Error("Friendbot no respondió");
}

export async function accountExists(addr: string) {
  try { await server.getAccount(addr); return true; } catch { return false; }
}

// Borrowers seen in recent `pay` events (RPC keeps ~7 days): feeds the liquidation radar.
export async function recentBorrowers(libreta: string): Promise<string[]> {
  const { sequence } = await server.getLatestLedger();
  const filters: S.rpc.Api.EventFilter[] = [{ type: "contract", contractIds: [libreta] }];
  // The RPC scans a bounded ledger window per call: keep paging with the cursor, even on empty pages.
  let res = await server.getEvents({ startLedger: Math.max(sequence - 17000, 1), filters, limit: 200 });
  const events = [...res.events];
  for (let i = 0; i < 25 && res.cursor; i++) {
    const ledger = Number(BigInt(res.cursor.split("-")[0]) >> 32n);
    if (ledger >= sequence) break;
    res = await server.getEvents({ cursor: res.cursor, filters, limit: 200 });
    events.push(...res.events);
  }
  const set = new Set<string>();
  for (const e of events) {
    for (const t of e.topic.slice(1)) {
      try { const a = S.scValToNative(t); if (typeof a === "string" && a.startsWith("G")) set.add(a); } catch {}
    }
  }
  return [...set];
}

export type Sale = { customer: string; amount: bigint; ts: number; tx: string };
/** Sales a shop made on credit through Fiado: `pay(user, payee=shop)` events of a libreta. */
export async function salesTo(libreta: string, shop: string): Promise<Sale[]> {
  const { sequence } = await server.getLatestLedger();
  const filters: S.rpc.Api.EventFilter[] = [{ type: "contract", contractIds: [libreta] }];
  let res = await server.getEvents({ startLedger: Math.max(sequence - 17000, 1), filters, limit: 200 });
  const events = [...res.events];
  for (let i = 0; i < 25 && res.cursor; i++) {
    const ledger = Number(BigInt(res.cursor.split("-")[0]) >> 32n);
    if (ledger >= sequence) break;
    res = await server.getEvents({ cursor: res.cursor, filters, limit: 200 });
    events.push(...res.events);
  }
  const out: Sale[] = [];
  for (const e of events) {
    try {
      const [name, user, payee] = e.topic.map((t) => S.scValToNative(t));
      if (name !== "pay" || payee !== shop) continue;
      out.push({ customer: String(user), amount: BigInt(S.scValToNative(e.value)), ts: Date.parse(e.ledgerClosedAt) / 1000, tx: e.txHash });
    } catch {}
  }
  return out.sort((a, b) => b.ts - a.ts);
}

// Contract error codes -> Spanish. The first `Error(Contract, #N)` in the diagnostics is the root cause.
const CODES: Record<string, Record<number, string>> = {
  libreta: { 1: "monto inválido", 2: "primero fija tu mandato", 3: "supera tu tope por pago", 4: "supera tu tope diario", 5: "esa libreta no está en mora", 6: "máximo 50 % de la deuda por cobro", 7: "colateral insuficiente", 8: "comisión inválida" },
  guard: { 1: "el precio del oráculo está viejo (>1 h): corre el relayer", 2: "el guardián dijo no: tu margen quedaría bajo 150 %" },
  pool: { 1: "pool sin borrower", 2: "monto inválido", 3: "el pool no tiene liquidez suficiente", 4: "no tienes tantas shares" },
  token: { 1: "monto negativo", 2: "saldo insuficiente", 3: "allowance insuficiente", 4: "ya usaste el faucet con esta dirección" },
};
export function humanize(e: unknown, ctx = "libreta"): string {
  const m = String((e as Error)?.message || e);
  if (/trustline/i.test(m)) return "te falta la trustline de USDC en tu wallet";
  const codes = [...m.matchAll(/Error\(Contract, #(\d+)\)/g)].map((x) => +x[1]);
  if (codes.length) {
    if (/check_borrow|fresh_price/.test(m) && CODES.guard[codes[0]]) return CODES.guard[codes[0]];
    if (CODES[ctx]?.[codes[0]]) return CODES[ctx][codes[0]];
  }
  return m.length > 240 ? m.slice(0, 240) + "…" : m;
}
