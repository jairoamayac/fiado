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
  if (sent.status === "ERROR") throw new Error("The network rejected the transaction");
  for (let i = 0; i < 40; i++) {
    const r = await server.getTransaction(sent.hash);
    if (r.status === "SUCCESS") return sent.hash;
    if (r.status === "FAILED") throw new Error("The transaction failed on-chain");
    await new Promise((ok) => setTimeout(ok, 1000));
  }
  throw new Error("Tiempo de espera agotado");
}

export async function friendbot(addr: string) {
  const r = await fetch(`https://friendbot.stellar.org/?addr=${addr}`);
  if (!r.ok && r.status !== 400) throw new Error("Friendbot did not respond");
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

type L3 = { en: string; es: string; pt: string };
const E = (en: string, es: string, pt: string): L3 => ({ en, es, pt });
const CODES: Record<string, Record<number, L3>> = {
  libreta: {
    1: E("invalid amount", "monto inválido", "valor inválido"),
    2: E("set your mandate first", "primero fija tu mandato", "defina seu mandato primeiro"),
    3: E("over your per-payment limit", "supera tu tope por pago", "acima do seu limite por pagamento"),
    4: E("over your daily limit", "supera tu tope diario", "acima do seu limite diário"),
    5: E("that tab is not past due", "esa libreta no está en mora", "essa caderneta não está inadimplente"),
    6: E("at most 50 % of the debt per collection", "máximo 50 % de la deuda por cobro", "no máximo 50 % da dívida por cobrança"),
    7: E("not enough backing", "colateral insuficiente", "garantia insuficiente"),
    8: E("invalid fee", "comisión inválida", "taxa inválida"),
  },
  guard: {
    1: E("the oracle price is stale (>1 h)", "el precio del oráculo está viejo (>1 h)", "o preço do oráculo está desatualizado (>1 h)"),
    2: E("the guard said no: your backing would drop below 150 %", "el guardián dijo no: tu respaldo quedaría bajo 150 %", "o guardião recusou: sua garantia ficaria abaixo de 150 %"),
  },
  pool: {
    1: E("pool has no borrower", "el fondo no tiene borrower", "o fundo não tem tomador"),
    2: E("invalid amount", "monto inválido", "valor inválido"),
    3: E("the pool does not have enough liquidity", "el fondo no tiene liquidez suficiente", "o fundo não tem liquidez suficiente"),
    4: E("you don't have that many shares", "no tienes tantas partes", "você não tem tantas cotas"),
    8: E("investment cap reached (80 %)", "tope de inversión alcanzado (80 %)", "limite de investimento atingido (80 %)"),
    9: E("the pool is paused: new credit is stopped", "el fondo está en pausa: no hay crédito nuevo", "o fundo está pausado: sem crédito novo"),
  },
  token: {
    1: E("negative amount", "monto negativo", "valor negativo"),
    2: E("insufficient balance", "saldo insuficiente", "saldo insuficiente"),
    3: E("insufficient allowance", "allowance insuficiente", "allowance insuficiente"),
    4: E("this address already used the faucet", "ya usaste el faucet con esta dirección", "este endereço já usou o faucet"),
  },
};
/** Contract error → a plain sentence in the user's language. The first `Error(Contract, #N)` is the root cause. */
export function humanize(e: unknown, ctx = "libreta", lang: "en" | "es" | "pt" = "en"): string {
  const m = String((e as Error)?.message || e);
  if (/trustline/i.test(m)) return { en: "your wallet needs a USDC trustline", es: "a tu wallet le falta la trustline de USDC", pt: "sua carteira precisa de uma trustline de USDC" }[lang];
  const codes = [...m.matchAll(/Error\(Contract, #(\d+)\)/g)].map((x) => +x[1]);
  if (codes.length) {
    if (/check_borrow|fresh_price/.test(m) && CODES.guard[codes[0]]) return CODES.guard[codes[0]][lang];
    if (CODES[ctx]?.[codes[0]]) return CODES[ctx][codes[0]][lang];
  }
  return m.length > 240 ? m.slice(0, 240) + "…" : m;
}
