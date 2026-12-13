/**
 * Truway bridge: export a Fiado statement in Truway's Proof of Spend shape (`proof-of-spend/1`).
 *
 * Truway (https://truway.xyz) records on Stellar what each payment bought: budget line, funder,
 * account, supporting document. Its standard and reference contract live at
 * https://github.com/truway-xyz/soroban-contracts (docs/proof-of-spend.md).
 *
 * What this is: every libreta line is mapped to the fields of a `payment_executed` record, with
 * identifiers hashed as the standard requires (SHA-256, never the raw id), so a shop, NGO or
 * cooperative paying on credit with Fiado can import its spending into a Truway budget.
 *
 * What it is not: Fiado's contracts do not declare `event_schema = proof-of-spend/1`. The standard
 * requires two-person approval for every payment, and a Fiado payment is signed by one person (the
 * tab owner). So this file is an export, marked as such, and `approver` is left empty.
 */
import type { Line } from "./fiado";

export const PROOF_OF_SPEND = "proof-of-spend/1";
export const TRUWAY_SPEC = "https://github.com/truway-xyz/soroban-contracts/blob/main/docs/proof-of-spend.md";

const sha256 = async (s: string) => {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
};

export type PosRecord = {
  event: "payment_executed";
  project: string; line: string; source: string;
  to: string; amount: string; currency: string;
  chart: string; account: string;
  receipt_hash: string; reference: string;
  proposer: string; approver: null;
  timestamp: string;
};

/** Map libreta lines to `proof-of-spend/1` payment records (7-decimal fixed point, like the spec). */
export async function toProofOfSpend(lines: Line[], ctx: { libreta: string; user: string; currency: string }) {
  const project = await sha256(`fiado:${ctx.libreta}:${ctx.user}`);
  const source = await sha256(`fiado:credit_pool:${ctx.libreta}`);
  const records: PosRecord[] = [];
  for (const l of lines) {
    const ts = new Date(Number(l.timestamp) * 1000).toISOString();
    const ref = `${ctx.libreta}:${ctx.user}:${l.timestamp}:${l.payee}:${l.amount}`;
    records.push({
      event: "payment_executed",
      project,
      line: await sha256(`memo:${l.memo}`), // the memo ("mercado", "arriendo"…) is the budget line
      source, // funded by Fiado's credit pool
      to: l.payee,
      amount: l.amount.toString(),
      currency: ctx.currency,
      chart: "IFRS",
      account: "", // to be mapped by the organisation in Truway
      receipt_hash: await sha256(JSON.stringify({ ...l, amount: l.amount.toString(), fee: l.fee.toString(), timestamp: l.timestamp.toString() })),
      reference: await sha256(ref),
      proposer: ctx.user,
      approver: null, // single signer: see the note above
      timestamp: ts,
    });
  }
  return {
    standard: PROOF_OF_SPEND,
    kind: "export", // not events from a conforming contract
    spec: TRUWAY_SPEC,
    generator: "Fiado (https://github.com/jairoamayac/fiado)",
    note: "Fiado statement mapped to proof-of-spend/1 payment fields. One signer per payment, so approver is empty; import into a Truway budget to approve and book it.",
    libreta: ctx.libreta,
    records,
  };
}

export async function downloadProofOfSpend(lines: Line[], ctx: { libreta: string; user: string; currency: string }) {
  const doc = await toProofOfSpend(lines, ctx);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" }));
  a.download = "fiado-proof-of-spend.json";
  a.click();
}

/* ------------------------------------------------------------------ shop side: sales on credit
 * Truway 2.0 is an automatic accountant for businesses: every charge, expense and payment lands
 * against the budget with its proof, and the books build themselves. Businesses that sell on
 * credit want to know who owes, how much and since when. With Fiado the shop is paid in full at
 * the moment of sale (the savers' pool lends to the customer), so for the shop's books a Fiado
 * sale is a cash sale, and the credit risk sits with the pool.
 *
 * This export is a journal (libro diario) in the shape Proof of Spend's "general ledger" section
 * describes: one entry per sale, debit and credit with account codes, and the on-chain proof.
 * Accounts default to Colombia's PUC (chart CO_PUC); the business maps them in Truway.
 */
import type { Sale } from "./stellar";

export const PUC = {
  cash: { code: "1110", name: "Bancos (bank / available funds)" },
  sales: { code: "4135", name: "Comercio al por mayor y al por menor (retail and wholesale sales)" },
} as const;

export function journalCsv(sales: Sale[], ctx: { shop: string; currency: string; libreta: string }) {
  const n = (x: bigint) => (Number(x) / 1e7).toFixed(2);
  const rows = [
    "entry,date,chart,account,account_name,debit,credit,currency,description,customer,proof_url",
  ];
  sales.slice().reverse().forEach((s, i) => {
    const date = new Date(s.ts * 1000).toISOString().slice(0, 10);
    const proof = `https://stellar.expert/explorer/testnet/tx/${s.tx}`;
    const desc = "Fiado credit sale (paid instantly by the pool)";
    const cust = `${s.customer.slice(0, 5)}…${s.customer.slice(-4)}`;
    rows.push([i + 1, date, "CO_PUC", PUC.cash.code, PUC.cash.name, n(s.amount), "0.00", ctx.currency, desc, cust, proof].join(","));
    rows.push([i + 1, date, "CO_PUC", PUC.sales.code, PUC.sales.name, "0.00", n(s.amount), ctx.currency, desc, cust, proof].join(","));
  });
  return rows.join("\n");
}

export function downloadJournal(sales: Sale[], ctx: { shop: string; currency: string; libreta: string }) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([journalCsv(sales, ctx)], { type: "text/csv" }));
  a.download = "fiado-libro-diario-truway.csv";
  a.click();
}
