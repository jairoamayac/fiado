import { createRoot } from "react-dom/client";
import { PrivyProvider } from "@privy-io/react-auth";
import { I18nProvider } from "@/lib/i18n";
import { WalletProvider } from "@/lib/wallet";
import { FiadoProvider } from "@/lib/fiado";
import App from "@/app/App";
import { MarginRing } from "@/app/kit";
import "./index.css";

document.documentElement.dataset.theme = localStorage.getItem("fiado.theme") || "cuaderno";

// Dev-only: /?gauge shows the margin gauge in every state.
const gauge = import.meta.env.DEV && new URLSearchParams(location.search).has("gauge");

createRoot(document.getElementById("root")!).render(gauge ? (
  <I18nProvider>
    <div className="grid grid-cols-2 gap-4 p-6 min-h-dvh" style={{ background: "linear-gradient(145deg,#ffb54d,#f7931a)" }}>
      {[null, 95, 135, 180, 400].map((v, i) => <MarginRing key={i} hp={v} onDark size={160} />)}
    </div>
  </I18nProvider>
) : (
  <PrivyProvider
    appId={import.meta.env.VITE_PRIVY_APP_ID}
    config={{ loginMethods: ["email", "google"], appearance: { theme: "light", accentColor: "#F7931A" } }}
  >
    <I18nProvider>
      <WalletProvider>
        <FiadoProvider>
          <App />
        </FiadoProvider>
      </WalletProvider>
    </I18nProvider>
  </PrivyProvider>
));
