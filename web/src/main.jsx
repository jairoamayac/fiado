import { createRoot } from "react-dom/client";
import { PrivyProvider } from "@privy-io/react-auth";
import { WalletProvider } from "./wallet";
import App from "./App";
import "./style.css";

createRoot(document.getElementById("root")).render(
  <PrivyProvider
    appId={import.meta.env.VITE_PRIVY_APP_ID}
    config={{ loginMethods: ["email", "google"], appearance: { theme: "light", accentColor: "#c2410c", logo: undefined } }}
  >
    <WalletProvider><App /></WalletProvider>
  </PrivyProvider>
);
