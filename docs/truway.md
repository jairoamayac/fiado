# Fiado × Truway

Fiado is built by the **Truway** team (Truway-Devteam).

[Truway](https://truway.xyz) traces how funds are budgeted, distributed and spent down to the last mile. Its open standard, **Proof of Spend** (`proof-of-spend/1`), records on Stellar what each payment bought. Specification and reference contract: [truway-xyz/soroban-contracts](https://github.com/truway-xyz/soroban-contracts).

## Why it fits

Truway 2.0 is an **automatic accountant** for businesses and institutions. Every charge, expense and payment lands against the budget with its proof and a second approval, the books build themselves, and payments settle on Stellar without the user ever seeing blockchain.

Many of the businesses Truway serves **sell on credit**, and one of their pains is credit control: who owes, how much, and since when. That is exactly the problem Fiado solves at the counter:
- the customer pays with their tab;
- the business is paid in full at the moment of sale;
- the savers' pool carries the credit.

## What is in Fiado today

### 1. Shop side: sales on credit, ready for Truway's books

On the **Get paid** screen, the shop sees **Sales on credit**: each customer who paid with their tab, the amount and the date, with a link to the on-chain proof. These are read from the libreta's `pay` events, through [`salesTo`](../web/src/lib/stellar.ts).

**Journal (Truway)** downloads a *libro diario* CSV, in the shape Proof of Spend's general-ledger section describes. Each sale becomes one entry:
- debit `1110` *Bancos*;
- credit `4135` *Comercio*;
- chart `CO_PUC`, the default; the business remaps it in Truway;
- the proof URL of the transaction.

For the shop's books, a Fiado sale is a **cash sale**: the receivable and its risk sit with Fiado's pool, not with the shop.

### 2. Customer side: the tab in Proof of Spend shape

The customer's export ([`web/src/lib/truway.ts`](../web/src/lib/truway.ts)): the libreta's statement can be downloaded in Proof of Spend shape. The **Truway** button sits next to "Export CSV" on Home.

Each libreta line becomes a `payment_executed` record with these fields:

| Proof of Spend field | Taken from |
|---|---|
| `project` | SHA-256 of the tab (libreta + user) |
| `line` | SHA-256 of the memo ("mercado", "arriendo", "transporte"…): the budget line |
| `source` | SHA-256 of the Fiado credit pool that funded the payment |
| `to`, `amount`, `currency` | Payee, amount (7-decimal fixed point, as in the spec) and the market's dollar |
| `receipt_hash`, `reference` | SHA-256 of the on-chain line and of its unique reference |
| `chart` | `IFRS`, left for the organisation to map |
| `proposer` | The tab owner |
| `approver` | Empty |

We are explicit about the limit. Fiado's contracts do **not** declare `event_schema = proof-of-spend/1`, and we do not claim conformance. The standard requires every payment to be proposed by one member and approved by another, while a Fiado payment has one signer: the tab owner, within the limits of their on-chain mandate. The file is therefore marked `"kind": "export"` and leaves `approver` empty. Approval and booking happen when the records are imported into a Truway budget.

## Where it goes next (not built yet)

1. **Fiado as a payment rail for Truway budgets.** A foundation or cooperative with a Truway `budget-treasury` could pay suppliers on credit through Fiado. Repayment would be a `payment_executed` approved by two members, and the libreta line would be its supporting document.
2. **Mandates as budget lines.** A Fiado mandate (per-payment and daily caps) maps naturally onto a Proof of Spend budget line with a `paid <= budget` invariant.
3. **Idle funds.** A treasury's earmarked funds could earn in the same Blend strategy Fiado's pool uses, keeping the `source` earmark.
