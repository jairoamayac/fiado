import { defineConfig } from "@caatinga/core";

// Identity used as admin/relayer/lender in the demo. Create it once:
//   stellar keys generate fiado-admin --network testnet --fund
const ADMIN = "fiado-admin";
// Circle testnet USDC (SAC). Get some at https://faucet.circle.com (Stellar testnet).
const CIRCLE_USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
// Blend v2 testnet (github.com/blend-capital/blend-utils, testnet.contracts.json): "TestnetV2" pool
// and the USDC it lends. On mainnet Blend's USDC is Circle's.
const BLEND_POOL = "CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF";
const BLEND_USDC = "CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU";
// Dedicated key the Cloudflare relayer Worker signs with (prices + Etherfuse yields only).
const RELAYER = "GATVCFPJ3RONDDXIALHQOTVXC4CZGB3W57JOJEEG3CHM7AHA527SQIUR";
const wasm = (name: string) => `./target/wasm32v1-none/release/${name}.wasm`;

export default defineConfig({
  project: "fiado",
  defaultNetwork: "testnet",
  contracts: {
    // Same WASM deployed twice: Caatinga tracks each instance separately in the artifacts.
    tbtc: {
      path: "./contracts/test_token",
      wasm: wasm("test_token"),
      // Test bitcoin (7 decimals, as any Stellar asset). Faucet: 0.01 tBTC per address.
      deployArgs: { admin: ADMIN, name: "Fiado Test Bitcoin", symbol: "tBTC", faucet_amount: 100000 },
    },
    fusd: {
      path: "./contracts/test_token",
      wasm: wasm("test_token"),
      deployArgs: { admin: ADMIN, name: "Fiado Dollar", symbol: "fUSD", faucet_amount: 10000000000 },
    },
    price_oracle: {
      path: "./contracts/price_oracle",
      wasm: wasm("price_oracle"),
      deployArgs: { admin: ADMIN, relayer: ADMIN },
    },
    // Etherfuse Stablebond yields (CETES, TESOURO, USTRY), pushed by the relayer Worker.
    yield_feed: {
      path: "./contracts/yield_feed",
      wasm: wasm("yield_feed"),
      deployArgs: { admin: ADMIN, relayer: ADMIN },
    },
    margin_guard: {
      path: "./contracts/margin_guard",
      wasm: wasm("margin_guard"),
      dependsOn: ["price_oracle"],
      deployArgs: {
        admin: ADMIN,
        oracle: "${contracts.price_oracle.contractId}",
        min_ratio_bps: 15000, // 150 % to open new debt
        liq_ratio_bps: 12000, // below 120 % anyone may liquidate
        max_age_secs: 3600,
      },
    },
    credit_pool: {
      path: "./contracts/credit_pool",
      wasm: wasm("credit_pool"),
      dependsOn: ["fusd"],
      deployArgs: { admin: ADMIN, token: "${contracts.fusd.contractId}" },
    },
    libreta: {
      path: "./contracts/libreta",
      wasm: wasm("libreta"),
      dependsOn: ["tbtc", "fusd", "credit_pool", "margin_guard"],
      deployArgs: {
        collateral_token: "${contracts.tbtc.contractId}",
        stable_token: "${contracts.fusd.contractId}",
        pool: "${contracts.credit_pool.contractId}",
        guard: "${contracts.margin_guard.contractId}",
        fee_bps: 50,
      },
    },
    // Second market, same code: borrow real Circle USDC against the same tBTC and the same guard.
    credit_pool_usdc: {
      path: "./contracts/credit_pool",
      wasm: wasm("credit_pool"),
      deployArgs: { admin: ADMIN, token: CIRCLE_USDC },
    },
    libreta_usdc: {
      path: "./contracts/libreta",
      wasm: wasm("libreta"),
      dependsOn: ["tbtc", "credit_pool_usdc", "margin_guard"],
      deployArgs: {
        collateral_token: "${contracts.tbtc.contractId}",
        stable_token: CIRCLE_USDC,
        pool: "${contracts.credit_pool_usdc.contractId}",
        guard: "${contracts.margin_guard.contractId}",
        fee_bps: 50,
      },
    },
    // Third market: Blend's USDC. Idle dollars in this pool are supplied to Blend and earn interest.
    credit_pool_blend: {
      path: "./contracts/credit_pool",
      wasm: wasm("credit_pool"),
      deployArgs: { admin: ADMIN, token: BLEND_USDC },
    },
    libreta_blend: {
      path: "./contracts/libreta",
      wasm: wasm("libreta"),
      dependsOn: ["tbtc", "credit_pool_blend", "margin_guard"],
      deployArgs: {
        collateral_token: "${contracts.tbtc.contractId}",
        stable_token: BLEND_USDC,
        pool: "${contracts.credit_pool_blend.contractId}",
        guard: "${contracts.margin_guard.contractId}",
        fee_bps: 50,
      },
    },
  },
  // Wiring that a constructor cannot do (circular: the pool must know the libreta, which needs the pool).
  postDeploy: [
    { contract: "credit_pool", method: "set_borrower", args: { borrower: "\\${contracts.libreta.contractId}" } /* escaped: Caatinga #356 */ },
    { contract: "credit_pool_usdc", method: "set_borrower", args: { borrower: "\\${contracts.libreta_usdc.contractId}" } },
    { contract: "credit_pool_blend", method: "set_borrower", args: { borrower: "\\${contracts.libreta_blend.contractId}" } },
    // Yield integrations: Blend (where idle dollars go) and the Etherfuse feed (benchmark).
    { contract: "credit_pool_blend", method: "set_strategy", args: { blend_pool: "\\" + BLEND_POOL } /* escaped: Caatinga #356, literal C... ids too */ },
    { contract: "credit_pool_blend", method: "set_feed", args: { feed: "\\${contracts.yield_feed.contractId}" } },
    { contract: "credit_pool", method: "set_feed", args: { feed: "\\${contracts.yield_feed.contractId}" } },
    { contract: "credit_pool_usdc", method: "set_feed", args: { feed: "\\${contracts.yield_feed.contractId}" } },
    { contract: "yield_feed", method: "set_rate", args: { bond: "\\CETES", bps: 534 } }, // seed; the relayer keeps it current
    // No seed price: the oracle's circuit breaker would then refuse the relayer's first real one.
    // Run `curl -X POST https://fiado-relayer.jairoamayac.workers.dev/sync` right after deploying.
    { contract: "fusd", method: "mint", args: { to: "${source.address}", amount: 50000000000 } },
    { contract: "credit_pool", method: "deposit", args: { lender: "${source.address}", amount: 50000000000 } },
    // Hand both feeds to the relayer Worker's key (it can only publish prices and yields).
    { contract: "price_oracle", method: "set_relayer", args: { relayer: RELAYER } },
    { contract: "yield_feed", method: "set_relayer", args: { relayer: RELAYER } },
  ],
  postDeployRead: [
    { contract: "libreta", method: "version", expect: "1" },
    { contract: "margin_guard", method: "version", expect: "1" },
    { contract: "credit_pool", method: "outstanding", expect: "\"0\"" },
    { contract: "credit_pool_blend", method: "strategy", expect: `"${BLEND_POOL}"` },
  ],
  networks: {
    testnet: {
      rpcUrl: "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015",
    },
  },
});
