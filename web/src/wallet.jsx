import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { usePrivy, useLogin, useLogout } from "@privy-io/react-auth";
import { useCreateWallet, useSignRawHash } from "@privy-io/react-auth/extended-chains";
import { StellarWalletsKit, Networks } from "@creit.tech/stellar-wallets-kit";
import { defaultModules } from "@creit.tech/stellar-wallets-kit/modules/utils";
import { S, NET } from "./stellar";

StellarWalletsKit.init({ modules: defaultModules(), network: Networks.TESTNET });

const hexToB64 = (h) => btoa(String.fromCharCode(...h.slice(2).match(/../g).map((b) => parseInt(b, 16))));
const Ctx = createContext(null);
export const useWallet = () => useContext(Ctx);

// Two ways in:
//  - Privy: email/Google -> embedded Stellar wallet (no extension). We sign the tx hash with ed25519.
//  - Stellar Wallets Kit: Freighter, xBull, Albedo, Lobstr, Hana, Rabet, Ledger…
export function WalletProvider({ children }) {
  const { ready, authenticated, user } = usePrivy();
  const { login } = useLogin();
  const { logout } = useLogout();
  const { createWallet } = useCreateWallet();
  const { signRawHash } = useSignRawHash();
  const [kitAddr, setKitAddr] = useState(null);
  const [creating, setCreating] = useState(false);

  const privyStellar = user?.linkedAccounts?.find((a) => a.type === "wallet" && a.chainType === "stellar")?.address;

  useEffect(() => {
    if (ready && authenticated && !privyStellar && !creating) {
      setCreating(true);
      createWallet({ chainType: "stellar" }).catch(console.error).finally(() => setCreating(false));
    }
  }, [ready, authenticated, privyStellar]); // eslint-disable-line

  const value = useMemo(() => {
    if (kitAddr) {
      return {
        address: kitAddr, kind: "wallet",
        sign: async (tx) => {
          const { signedTxXdr } = await StellarWalletsKit.signTransaction(tx.toXDR(), { networkPassphrase: NET, address: kitAddr });
          return S.TransactionBuilder.fromXDR(signedTxXdr, NET);
        },
        disconnect: async () => { await StellarWalletsKit.disconnect(); setKitAddr(null); },
      };
    }
    if (authenticated && privyStellar) {
      return {
        address: privyStellar, kind: "privy", email: user?.email?.address || user?.google?.email,
        sign: async (tx) => {
          const { signature } = await signRawHash({ address: privyStellar, chainType: "stellar", hash: `0x${tx.hash().toString("hex")}` });
          tx.addSignature(privyStellar, hexToB64(signature));
          return tx;
        },
        disconnect: logout,
      };
    }
    return { address: null, creating: authenticated && !privyStellar };
  }, [kitAddr, authenticated, privyStellar, user]); // eslint-disable-line

  const connectKit = async () => {
    const { address } = await StellarWalletsKit.authModal();
    setKitAddr(address);
  };

  return <Ctx.Provider value={{ ...value, ready, loginPrivy: login, connectKit }}>{children}</Ctx.Provider>;
}
