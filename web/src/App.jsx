import { useCallback, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useWallet } from "./wallet";
import {
  IDS, MARKETS, REFLECTOR, read, safeRead, write, friendbot, accountExists, recentBorrowers,
  toUnits, fmt, short, v, humanize,
} from "./stellar";

const params = new URLSearchParams(location.search);
const TABS = [
  ["pagar", "💳 Pagar"],
  ["cobrar", "🏪 Cobrar"],
  ["ahorrar", "🐷 Ahorrar"],
  ["liquidar", "⚖️ Liquidar"],
  ["precio", "📈 Precio"],
];

export default function App() {
  const w = useWallet();
  const [tab, setTab] = useState(params.get("to") ? "pagar" : "pagar");
  const [mk, setMk] = useState(params.get("m") === "usdc" ? "usdc" : "fusd");
  const M = MARKETS[mk];
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState(false);
  const [s, setS] = useState({});
  const [tick, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);

  const note = (text, cls = "") => setLog((l) => [{ text, cls, t: new Date().toLocaleTimeString() }, ...l].slice(0, 30));

  const act = useCallback(async (label, contract, fn, args, ctx) => {
    if (!w.address) return note("Conéctate primero", "bad");
    setBusy(true);
    note(`${label}…`);
    try {
      if (!(await accountExists(w.address))) { note("Fondeando tu cuenta con Friendbot (XLM de testnet)…"); await friendbot(w.address); }
      const hash = await write(w.sign, w.address, contract, fn, args);
      note(<>{label} ✓ <a target="_blank" href={`https://stellar.expert/explorer/testnet/tx/${hash}`}>{hash.slice(0, 10)}…</a></>, "ok");
    } catch (e) {
      note(`${label} ✗ ${humanize(e, ctx)}`, "bad");
    } finally { setBusy(false); refresh(); }
  }, [w.address, w.sign]);

  useEffect(() => {
    let live = true;
    (async () => {
      const me = w.address;
      const [price, params_, assets, out, refl] = await Promise.all([
        safeRead(IDS.oracle, "lastprice"), safeRead(IDS.guard, "params"),
        safeRead(M.pool, "total_assets"), safeRead(M.pool, "outstanding"),
        safeRead(REFLECTOR, "lastprice", [v.other("BTC")]),
      ]);
      const mine = me ? await Promise.all([
        safeRead(M.libreta, "position", [v.addr(me)], me), safeRead(M.libreta, "health", [v.addr(me)], me),
        safeRead(M.libreta, "mandate", [v.addr(me)], me), safeRead(M.libreta, "statement", [v.addr(me)], me),
        safeRead(IDS.tbtc, "balance", [v.addr(me)], me), safeRead(M.stable, "balance", [v.addr(me)], me),
        safeRead(M.pool, "shares", [v.addr(me)], me),
      ]) : [];
      if (!live) return;
      const [pos, health, mandate, statement, btcBal, usdBal, shares] = mine;
      setS({ price, params: params_, assets, out, refl, pos, health, mandate, statement, btcBal, usdBal, shares });
    })();
    return () => { live = false; };
  }, [w.address, mk, tick]); // eslint-disable-line

  useEffect(() => { const t = setInterval(refresh, 20000); return () => clearInterval(t); }, []);

  const btcUsd = s.price ? Number(s.price.price) / 1e7 : 0;
  const collUsd = s.pos ? (Number(s.pos.collateral) / 1e7) * btcUsd : 0;
  const maxDebt = collUsd / 1.5;
  const debt = s.pos ? Number(s.pos.debt) / 1e7 : 0;
  const hp = s.pos && s.pos.debt > 0n ? Number(s.health) / 100 : null;
  const ctx = { w, M, mk, s, act, busy, btcUsd, collUsd, maxDebt, debt, hp, note, refresh };

  return (
    <main>
      <header>
        <div>
          <h1>📒 Fiado</h1>
          <p className="sub">Paga en dólares desde tu bitcoin, sin venderlo · Stellar testnet · 7 contratos Soroban cableados con Caatinga</p>
        </div>
        <Connect w={w} />
      </header>

      <div className="row market">
        Mercado:
        {Object.entries(MARKETS).map(([k, m]) => (
          <button key={k} className={k === mk ? "chip on" : "chip"} onClick={() => setMk(k)}>{m.label}</button>
        ))}
      </div>

      <div className="grid">
        <Stat k="BTC (oráculo Fiado)" val={btcUsd ? `$${btcUsd.toLocaleString("es", { maximumFractionDigits: 0 })}` : "–"}
          sub={s.price ? `hace ${ago(s.price.timestamp)}` : ""} />
        <Stat k="Tu respaldo" val={s.pos ? `${fmt(s.pos.collateral, 6)} tBTC` : "–"} sub={collUsd ? `≈ $${collUsd.toFixed(2)}` : ""} />
        <Stat k="Tu deuda" val={s.pos ? `$${debt.toFixed(2)}` : "–"} sub={maxDebt ? `cupo: $${Math.max(maxDebt - debt, 0).toFixed(2)}` : ""} />
        <Stat k="Margen" val={hp === null ? (s.pos ? "∞" : "–") : `${hp.toFixed(0)} %`}
          cls={hp === null ? "" : hp >= 150 ? "ok" : hp >= 120 ? "warn" : "bad"} sub="mín. 150 % · mora < 120 %" />
        <Stat k={`Pool ${M.label}`} val={s.assets != null ? `$${fmt(s.assets, 0)}` : "–"} sub={s.out != null ? `prestado $${fmt(s.out, 2)}` : ""} />
      </div>
      {hp !== null && <Bar hp={hp} />}

      <nav>{TABS.map(([k, l]) => <button key={k} className={k === tab ? "tab on" : "tab"} onClick={() => setTab(k)}>{l}</button>)}</nav>

      {tab === "pagar" && <Pagar {...ctx} />}
      {tab === "cobrar" && <Cobrar {...ctx} />}
      {tab === "ahorrar" && <Ahorrar {...ctx} />}
      {tab === "liquidar" && <Liquidar {...ctx} />}
      {tab === "precio" && <Precio {...ctx} />}

      <section>
        <h2>Registro</h2>
        <div className="log">{log.map((l, i) => <div key={i} className={l.cls}>{l.t} {l.text}</div>)}</div>
      </section>
      <footer>
        Contratos: <a target="_blank" href={`https://stellar.expert/explorer/testnet/contract/${M.libreta}`}>libreta</a> ·{" "}
        <a target="_blank" href={`https://stellar.expert/explorer/testnet/contract/${M.pool}`}>pool</a> ·{" "}
        <a target="_blank" href={`https://stellar.expert/explorer/testnet/contract/${IDS.guard}`}>guardián</a> ·{" "}
        <a target="_blank" href={`https://stellar.expert/explorer/testnet/contract/${IDS.oracle}`}>oráculo</a> ·{" "}
        <a target="_blank" href="https://github.com/jairoamayac/fiado">código</a>
      </footer>
    </main>
  );
}

const ago = (ts) => {
  const s = Math.max(0, Math.floor(Date.now() / 1000 - Number(ts)));
  return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h`;
};

function Stat({ k, val, sub, cls = "" }) {
  return <div className="card"><div className="k">{k}</div><div className={`v ${cls}`}>{val}</div><div className="k">{sub}</div></div>;
}

function Bar({ hp }) {
  const pct = Math.min(100, (hp / 300) * 100);
  return (
    <div className="bar">
      <div className={`fill ${hp >= 150 ? "ok" : hp >= 120 ? "warn" : "bad"}`} style={{ width: `${pct}%` }} />
      <span className="mark" style={{ left: "40%" }}>120 %</span>
      <span className="mark" style={{ left: "50%" }}>150 %</span>
    </div>
  );
}

function Connect({ w }) {
  if (w.address) {
    return (
      <div className="who">
        <span>{w.kind === "privy" ? `✉️ ${w.email || "Privy"}` : "👛 Wallet"} · <b>{short(w.address)}</b></span>
        <button className="ghost" onClick={() => navigator.clipboard.writeText(w.address)}>copiar</button>
        <button className="ghost" onClick={w.disconnect}>salir</button>
      </div>
    );
  }
  return (
    <div className="row">
      <button disabled={!w.ready || w.creating} onClick={w.loginPrivy}>{w.creating ? "Creando wallet…" : "Entrar con email / Google"}</button>
      <button className="ghost" onClick={w.connectKit}>Conectar wallet (Freighter, xBull…)</button>
    </div>
  );
}

function Field({ label, value, set, size = 8, ...rest }) {
  return <label className="field">{label}<input value={value} onChange={(e) => set(e.target.value)} size={size} {...rest} /></label>;
}

function Pagar({ w, M, mk, s, act, busy, btcUsd, maxDebt, debt }) {
  const [dep, setDep] = useState("0.002");
  const [cap, setCap] = useState("50");
  const [day, setDay] = useState("100");
  const [to, setTo] = useState(params.get("to") || "");
  const [amt, setAmt] = useState(params.get("amt") || "25");
  const [memo, setMemo] = useState(params.get("memo") || "mercado");
  const [rep, setRep] = useState("10");
  const [wd, setWd] = useState("0.0005");
  const me = w.address && v.addr(w.address);
  const fee = (Number(amt) || 0) * 0.005;
  const afterHp = maxDebt ? ((maxDebt * 1.5) / (debt + Number(amt) + fee)) * 100 : 0;

  return (
    <>
      {params.get("to") && <div className="banner">🏪 Cobro de <b>{short(params.get("to"))}</b>: ${params.get("amt")} · {params.get("memo")}</div>}
      <section>
        <h2>1 · Respaldo en bitcoin</h2>
        <p className="k">Saldo en tu wallet: {fmt(s.btcBal, 6)} tBTC. El faucet da 0,01 tBTC por dirección.</p>
        <div className="row">
          <button disabled={busy} onClick={() => act("Faucet tBTC", IDS.tbtc, "faucet", [me], "token")}>Pedir tBTC</button>
          <Field label="tBTC" value={dep} set={setDep} />
          <button disabled={busy} onClick={() => act("Depositar respaldo", M.libreta, "deposit", [me, v.i128(toUnits(dep))])}>Depositar</button>
          {mk === "fusd" && <button className="ghost" disabled={busy} onClick={() => act("Faucet fUSD", M.stable, "faucet", [me], "token")}>Pedir fUSD (para repagar)</button>}
        </div>
      </section>
      <section>
        <h2>2 · Tu mandato</h2>
        <p className="k">{s.mandate ? `Actual: hasta $${fmt(s.mandate.per_payment_cap)} por pago y $${fmt(s.mandate.daily_cap)} al día.` : "Sin mandato: los contratos no te dejarán pagar hasta fijarlo."}</p>
        <div className="row">
          <Field label="Tope por pago $" value={cap} set={setCap} size={6} />
          <Field label="Tope diario $" value={day} set={setDay} size={6} />
          <button disabled={busy} onClick={() => act("Guardar mandato", M.libreta, "set_mandate", [me, v.i128(toUnits(cap)), v.i128(toUnits(day))])}>Guardar</button>
        </div>
      </section>
      <section className="hl">
        <h2>3 · Pagar en {mk === "usdc" ? "USDC" : "dólares"}</h2>
        <div className="row">
          <Field label="A (dirección G…)" value={to} set={setTo} size={30} />
          <Field label="$" value={amt} set={setAmt} size={6} />
          <Field label="Memo" value={memo} set={setMemo} size={10} maxLength={32} />
          <button className="alt" disabled={busy || !to} onClick={() => act("Pagar", M.libreta, "pay", [me, v.addr(to.trim()), v.i128(toUnits(amt)), v.sym((memo || "pago").replace(/[^A-Za-z0-9_]/g, "_"))])}>Pagar fiado</button>
        </div>
        {btcUsd > 0 && maxDebt > 0 && (
          <p className="k">Comisión ${fee.toFixed(4)} (0,5 % para los ahorradores) · margen después del pago ≈ <b className={afterHp >= 150 ? "ok" : "bad"}>{afterHp.toFixed(0)} %</b>
            {afterHp < 150 && " → el guardián lo va a rechazar"}</p>
        )}
      </section>
      <section>
        <h2>4 · Repagar o retirar respaldo</h2>
        <p className="k">Saldo {M.label}: {fmt(s.usdBal)}</p>
        <div className="row">
          <Field label="$" value={rep} set={setRep} size={6} />
          <button disabled={busy} onClick={() => act("Repagar", M.libreta, "repay", [me, me, v.i128(toUnits(rep))])}>Repagar</button>
          <button className="ghost" disabled={busy || !debt} onClick={() => setRep(String((debt).toFixed(7)))}>todo</button>
          <Field label="tBTC" value={wd} set={setWd} />
          <button disabled={busy} onClick={() => act("Retirar respaldo", M.libreta, "withdraw", [me, v.i128(toUnits(wd))])}>Retirar</button>
        </div>
      </section>
      <Statement s={s} />
    </>
  );
}

function Statement({ s }) {
  const rows = (s.statement || []).slice().reverse();
  return (
    <section>
      <h2>📒 Tu libreta</h2>
      <table>
        <thead><tr><th>Fecha</th><th>A quién</th><th>Monto</th><th>Comisión</th><th>Memo</th></tr></thead>
        <tbody>
          {rows.length ? rows.map((l, i) => (
            <tr key={i}><td>{new Date(Number(l.timestamp) * 1000).toLocaleString("es")}</td><td>{short(l.payee)}</td><td>${fmt(l.amount)}</td><td>${fmt(l.fee, 4)}</td><td>{l.memo}</td></tr>
          )) : <tr><td colSpan={5} className="k">Sin pagos todavía</td></tr>}
        </tbody>
      </table>
      {rows.length > 0 && <button className="ghost" onClick={() => csv(rows)}>Descargar CSV</button>}
    </section>
  );
}

function csv(rows) {
  const body = ["fecha,destino,monto,comision,memo", ...rows.map((l) =>
    [new Date(Number(l.timestamp) * 1000).toISOString(), l.payee, fmt(l.amount, 7).replace(",", "."), fmt(l.fee, 7).replace(",", "."), l.memo].join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type: "text/csv" }));
  a.download = "libreta-fiado.csv";
  a.click();
}

function Cobrar({ w, mk, M, s }) {
  const [to, setTo] = useState(w.address || "");
  const [amt, setAmt] = useState("12");
  const [memo, setMemo] = useState("tienda");
  const [sales, setSales] = useState(null);
  useEffect(() => { if (w.address) setTo(w.address); }, [w.address]);
  const url = `${location.origin}${location.pathname}?to=${to}&amt=${amt}&memo=${encodeURIComponent(memo)}&m=${mk}`;
  useEffect(() => { if (to) safeRead(M.stable, "balance", [v.addr(to)]).then(setSales); }, [to, M.stable, s]);
  return (
    <section className="hl">
      <h2>Cobra con un QR</h2>
      <p className="k">El cliente lo escanea, abre Fiado con todo lleno y paga desde su bitcoin. Tú recibes {M.label} al instante.</p>
      <div className="row">
        <Field label="Tu dirección" value={to} set={setTo} size={30} />
        <Field label="$" value={amt} set={setAmt} size={6} />
        <Field label="Memo" value={memo} set={setMemo} size={10} />
      </div>
      {to.startsWith("G") && (
        <div className="qr">
          <QRCodeSVG value={url} size={200} />
          <div>
            <p><b>${amt}</b> · {memo}</p>
            <button className="ghost" onClick={() => navigator.clipboard.writeText(url)}>Copiar link de cobro</button>
            <p className="k">Saldo recibido en esta dirección: <b>{fmt(sales)} {mk === "usdc" ? "USDC" : "fUSD"}</b></p>
          </div>
        </div>
      )}
    </section>
  );
}

function Ahorrar({ w, M, mk, s, act, busy }) {
  const [amt, setAmt] = useState("100");
  const [sh, setSh] = useState("");
  const me = w.address && v.addr(w.address);
  const util = s.assets ? (Number(s.out) / Number(s.assets)) * 100 : 0;
  return (
    <section>
      <h2>Pon la plata del fondo y gana el 0,5 % de cada pago</h2>
      <p className="k">Activos ${fmt(s.assets)} · prestado ${fmt(s.out)} · utilización {util.toFixed(1)} %. Tus shares: {fmt(s.shares, 4)} · tu saldo {fmt(s.usdBal)} {M.label}.</p>
      {mk === "usdc" && <p className="k">¿Sin USDC? Pide en <a target="_blank" href="https://faucet.circle.com">faucet.circle.com</a> (Stellar testnet) tras añadir la trustline USDC en tu wallet.</p>}
      <div className="row">
        {mk === "fusd" && <button className="ghost" disabled={busy} onClick={() => act("Faucet fUSD", M.stable, "faucet", [me], "token")}>Pedir fUSD</button>}
        <Field label="$" value={amt} set={setAmt} size={8} />
        <button disabled={busy} onClick={() => act("Depositar en el pool", M.pool, "deposit", [me, v.i128(toUnits(amt))], "pool")}>Depositar</button>
        <Field label="Shares" value={sh} set={setSh} size={8} placeholder={fmt(s.shares, 7)} />
        <button disabled={busy} onClick={() => act("Retirar del pool", M.pool, "withdraw", [me, v.i128(sh ? toUnits(sh) : BigInt(s.shares || 0))], "pool")}>Retirar</button>
      </div>
    </section>
  );
}

function Liquidar({ w, M, act, busy, s }) {
  const [rows, setRows] = useState(null);
  const [scan, setScan] = useState(false);
  const me = w.address && v.addr(w.address);
  const load = async () => {
    setScan(true);
    try {
      const users = await recentBorrowers(M.libreta);
      const out = [];
      for (const u of users) {
        const p = await safeRead(M.libreta, "position", [v.addr(u)]);
        if (!p || p.debt <= 0n) continue;
        const h = await safeRead(M.libreta, "health", [v.addr(u)]);
        out.push({ u, p, h: Number(h) / 100 });
      }
      setRows(out.sort((a, b) => a.h - b.h));
    } finally { setScan(false); }
  };
  useEffect(() => { load(); }, [M.libreta, s.price?.price]); // eslint-disable-line
  return (
    <section>
      <h2>Radar de mora</h2>
      <p className="k">Cualquiera puede cobrar una libreta bajo 120 %: pagas hasta el 50 % de la deuda y recibes ese valor en tBTC + 5 % de bono. Sin keeper privilegiado.</p>
      <button className="ghost" disabled={scan} onClick={load}>{scan ? "Buscando…" : "Actualizar"}</button>
      <table>
        <thead><tr><th>Libreta</th><th>Respaldo</th><th>Deuda</th><th>Margen</th><th></th></tr></thead>
        <tbody>
          {rows?.length ? rows.map(({ u, p, h }) => (
            <tr key={u}>
              <td>{short(u)}</td><td>{fmt(p.collateral, 6)} tBTC</td><td>${fmt(p.debt)}</td>
              <td className={h >= 150 ? "ok" : h >= 120 ? "warn" : "bad"}>{h.toFixed(0)} %</td>
              <td>{h < 120 && <button className="alt" disabled={busy}
                onClick={() => act("Cobrar libreta", M.libreta, "liquidate", [me, v.addr(u), v.i128(p.debt / 2n)])}>Cobrar 50 %</button>}</td>
            </tr>
          )) : <tr><td colSpan={5} className="k">{rows ? "Nadie con deuda en los últimos días" : "…"}</td></tr>}
        </tbody>
      </table>
    </section>
  );
}

function Precio({ s, btcUsd }) {
  const refl = s.refl ? Number(s.refl.price) / 1e14 : 0;
  const diff = refl && btcUsd ? ((btcUsd - refl) / refl) * 100 : 0;
  const p = s.params;
  return (
    <section>
      <h2>De dónde sale el precio</h2>
      <div className="grid">
        <Stat k="Reflector (SEP-40, testnet)" val={refl ? `$${refl.toLocaleString("es", { maximumFractionDigits: 0 })}` : "–"} sub={s.refl ? `hace ${ago(s.refl.timestamp)}` : ""} />
        <Stat k="Oráculo de Fiado" val={btcUsd ? `$${btcUsd.toLocaleString("es", { maximumFractionDigits: 0 })}` : "–"} sub={s.price ? `hace ${ago(s.price.timestamp)}` : ""} />
        <Stat k="Diferencia" val={`${diff.toFixed(1)} %`} cls={Math.abs(diff) < 2 ? "ok" : "warn"} sub={Math.abs(diff) > 2 ? "¿demo de caída?" : "en sincronía"} />
      </div>
      <p className="k">El relayer (<code>scripts/relayer.sh</code>) copia el precio de Reflector al oráculo de Fiado. Para la demo, <code>--crash 50</code> publica BTC 50 % abajo: verás al guardián rechazar pagos y aparecer libretas en el radar de mora.</p>
      {p && <p className="k">Guardián: abrir deuda ≥ {Number(p.min_ratio_bps) / 100} % · mora &lt; {Number(p.liq_ratio_bps) / 100} % · precio válido {Number(p.max_age_secs) / 60} min.</p>}
    </section>
  );
}
