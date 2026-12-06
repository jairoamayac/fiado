import { Keypair, Networks, TransactionBuilder, Contract, rpc, nativeToScVal, scValToNative, xdr, Account } from "@stellar/stellar-sdk";
import artifacts from "../../caatinga.artifacts.json";

interface Env { RPC_URL: string; REFLECTOR: string; RELAYER_SECRET: string }

const ORACLE = artifacts.networks.testnet.contracts.price_oracle.contractId;
const FEED = (artifacts.networks.testnet.contracts as Record<string, { contractId: string }>).yield_feed.contractId;
// Etherfuse Stablebonds we publish on-chain (public API: api.etherfuse.com/lookup/bonds/cost).
const BONDS = ["CETES", "TESOURO", "USTRY"];
const NET = Networks.TESTNET;

async function read(server: rpc.Server, contract: string, fn: string, args: xdr.ScVal[], from: string) {
  const tx = new TransactionBuilder(new Account(from, "0"), { fee: "100", networkPassphrase: NET })
    .addOperation(new Contract(contract).call(fn, ...args)).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return scValToNative(sim.result!.retval);
}

/** Submit one contract call and wait for it; retries twice (testnet RPC drops some sends). */
async function invoke(server: rpc.Server, kp: Keypair, contract: string, fn: string, args: xdr.ScVal[]) {
  let err: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return await invokeOnce(server, kp, contract, fn, args); } catch (e) { err = e; }
  }
  throw err;
}

async function invokeOnce(server: rpc.Server, kp: Keypair, contract: string, fn: string, args: xdr.ScVal[]) {
  const acct = await server.getAccount(kp.publicKey());
  let tx = new TransactionBuilder(acct, { fee: "1000000", networkPassphrase: NET })
    .addOperation(new Contract(contract).call(fn, ...args)).setTimeout(60).build();
  tx = await server.prepareTransaction(tx);
  tx.sign(kp);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error(`${fn} send failed`);
  // Wait for inclusion so the next call gets a fresh sequence number.
  for (let i = 0; i < 20; i++) {
    const r = await server.getTransaction(sent.hash);
    if (r.status === "SUCCESS") return sent.hash;
    if (r.status === "FAILED") throw new Error(`${fn} failed`);
    await new Promise((ok) => setTimeout(ok, 1500));
  }
  throw new Error(`${fn} not confirmed`);
}

/** Copy Etherfuse's current yields (basis points) into the yield_feed contract. */
async function syncYields(env: Env) {
  const server = new rpc.Server(env.RPC_URL);
  const kp = Keypair.fromSecret(env.RELAYER_SECRET);
  const res = await fetch("https://api.etherfuse.com/lookup/bonds/cost", { headers: { "user-agent": "fiado-relayer" } });
  const data = (await res.json()) as Record<string, { bond_symbol: string; current_basis_points: number }>;
  const out: Record<string, number> = {};
  for (const b of Object.values(data)) {
    if (!BONDS.includes(b.bond_symbol) || !(b.current_basis_points > 0)) continue;
    await invoke(server, kp, FEED, "set_rate", [xdr.ScVal.scvSymbol(b.bond_symbol), nativeToScVal(b.current_basis_points, { type: "u32" })]);
    out[b.bond_symbol] = b.current_basis_points;
  }
  return out;
}

async function sync(env: Env) {
  const server = new rpc.Server(env.RPC_URL);
  const kp = Keypair.fromSecret(env.RELAYER_SECRET);
  const btc = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol("BTC")]);
  const r = await read(server, env.REFLECTOR, "lastprice", [btc], kp.publicKey());
  if (!r?.price) throw new Error("Reflector returned no BTC price");
  const price = BigInt(r.price) / 10_000_000n; // Reflector: 14 decimals -> Fiado: 7 decimals

  const acct = await server.getAccount(kp.publicKey());
  let tx = new TransactionBuilder(acct, { fee: "1000000", networkPassphrase: NET })
    .addOperation(new Contract(ORACLE).call("set_price", nativeToScVal(price, { type: "i128" })))
    .setTimeout(60).build();
  tx = await server.prepareTransaction(tx);
  tx.sign(kp);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error("send failed");
  return { price: Number(price) / 1e7, hash: sent.hash };
}

export default {
  async scheduled(c: ScheduledController, env: Env) {
    console.log("sync", await sync(env));
    // Bond yields move slowly: refresh them once an hour.
    if (new Date(c.scheduledTime).getUTCMinutes() < 5) console.log("yields", await syncYields(env));
  },
  // GET / -> status; POST /sync -> manual sync (for the demo video)
  async fetch(req: Request, env: Env) {
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname === "/sync") return Response.json(await sync(env));
    if (req.method === "POST" && url.pathname === "/sync-yields") return Response.json(await syncYields(env));
    const server = new rpc.Server(env.RPC_URL);
    const kp = Keypair.fromSecret(env.RELAYER_SECRET);
    const p = await read(server, ORACLE, "lastprice", [], kp.publicKey());
    const age = Math.floor(Date.now() / 1000) - Number(p.timestamp);
    return Response.json({ oracle: ORACLE, btcUsd: Number(p.price) / 1e7, ageSeconds: age, fresh: age < 3600 },
      { headers: { "access-control-allow-origin": "*" } });
  },
};
