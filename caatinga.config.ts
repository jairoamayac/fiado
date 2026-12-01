import { defineConfig } from "@caatinga/core";

// Identity used as admin/relayer/lender in the demo. Create it once:
//   stellar keys generate fiado-admin --network testnet --fund
const ADMIN = "fiado-admin";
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
  },
  // Wiring that a constructor cannot do (circular: the pool must know the libreta, which needs the pool).
  postDeploy: [
    { contract: "credit_pool", method: "set_borrower", args: { borrower: "\\${contracts.libreta.contractId}" } /* escaped: Caatinga #356 */ },
    { contract: "price_oracle", method: "set_price", args: { price: 1000000000000 } }, // 1 BTC = 100,000 USD
    { contract: "fusd", method: "mint", args: { to: "${source.address}", amount: 50000000000 } },
    { contract: "credit_pool", method: "deposit", args: { lender: "${source.address}", amount: 50000000000 } },
  ],
  postDeployRead: [
    { contract: "libreta", method: "version", expect: "1" },
    { contract: "margin_guard", method: "version", expect: "1" },
    { contract: "credit_pool", method: "outstanding", expect: "\"0\"" },
  ],
  networks: {
    testnet: {
      rpcUrl: "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015",
    },
  },
});
