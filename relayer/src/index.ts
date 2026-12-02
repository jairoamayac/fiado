import { Keypair, Networks, TransactionBuilder, Contract, rpc, nativeToScVal, scValToNative, xdr, Account } from "@stellar/stellar-sdk";
import artifacts from "../../caatinga.artifacts.json";

interface Env { RPC_URL: string; REFLECTOR: string; RELAYER_SECRET: string }

const ORACLE = artifacts.networks.testnet.contracts.price_oracle.contractId;
const NET = Networks.TESTNET;

async function read(server: rpc.Server, contract: string, fn: string, args: xdr.ScVal[], from: string) {
  const tx = new TransactionBuilder(new Account(from, "0"), { fee: "100", networkPassphrase: NET })
    .addOperation(new Contract(contract).call(fn, ...args)).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return scValToNative(sim.result!.retval);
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
  async scheduled(_c: ScheduledController, env: Env) {
    console.log("sync", await sync(env));
  },
  // GET / -> status; POST /sync -> manual sync (for the demo video)
  async fetch(req: Request, env: Env) {
    const url = new URL(req.url);
    if (req.method === "POST" && url.pathname === "/sync") return Response.json(await sync(env));
    const server = new rpc.Server(env.RPC_URL);
    const kp = Keypair.fromSecret(env.RELAYER_SECRET);
    const p = await read(server, ORACLE, "lastprice", [], kp.publicKey());
    const age = Math.floor(Date.now() / 1000) - Number(p.timestamp);
    return Response.json({ oracle: ORACLE, btcUsd: Number(p.price) / 1e7, ageSeconds: age, fresh: age < 3600 },
      { headers: { "access-control-allow-origin": "*" } });
  },
};
