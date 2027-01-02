import { type BillDraft, blankBill, runningTotal } from "./bill";
import { type ExpenseDraft, today, withBill } from "./draft";
import { MAX_PAISE, moneyInput } from "./money";
import type { Member } from "./types";

/** What the AI is asked to return. It is checked below before any of it is used. */
export interface Receipt {
  readable?: unknown; merchant?: unknown; date?: unknown; items?: unknown;
  tax?: unknown; service?: unknown; discount?: unknown; roundOff?: unknown; total?: unknown;
}

const paise = (v: unknown): number => {
  const n = typeof v === "number" ? Math.round(v * 100) : 0;
  return Number.isSafeInteger(n) && Math.abs(n) <= MAX_PAISE ? n : 0;
};
const words = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max).trim() : "");

function billDate(v: unknown, now: Date): string | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const [y, m, d] = v.split("-").map(Number);
  const date = new Date(y!, m! - 1, d);
  const real = date.getMonth() === m! - 1 && date.getDate() === d;
  return real && date <= now && now.getTime() - date.getTime() < 400 * 86_400_000 ? today(date) : null;
}

/** Turns the answer into a filled-in form, or null if there is nothing usable. The person still checks and saves it. */
export function draftFromReceipt(r: Receipt | null, draft: ExpenseDraft, members: Member[], now = new Date()): ExpenseDraft | null {
  if (!r || r.readable === false || !Array.isArray(r.items)) return null;
  const rows = r.items.slice(0, 60).flatMap((x: { name?: unknown; quantity?: unknown; amount?: unknown } | null) => {
    const amount = paise(x?.amount);
    if (amount <= 0) return [];
    const count = typeof x?.quantity === "number" && Number.isInteger(x.quantity) && x.quantity > 1 && x.quantity < 1000 ? ` × ${x.quantity}` : "";
    return [{ name: (words(x?.name, 50) || "Item") + count, amount }];
  });
  if (!rows.length) return null;

  const items = rows.reduce((sum, x) => sum + x.amount, 0);
  const total = Math.max(0, paise(r.total));
  let tax = Math.max(0, paise(r.tax)), tip = Math.max(0, paise(r.service)), discount = Math.abs(paise(r.discount));
  const round = paise(r.roundOff);
  // Many bills print the tax that is already inside the prices. Adding it again would be wrong.
  const near = (a: number) => Math.abs(a - total) <= 100;
  if (total && !near(items + tax + tip - discount + round) && near(items + tip - discount + round)) tax = 0;
  if (Math.abs(round) <= 100) { if (round > 0) tax += round; else discount -= round; }

  const blank = blankBill(members), extra = (v: number) => ({ value: v ? moneyInput(v) : "", percent: false });
  const bill: BillDraft = {
    items: rows.map((x, i) => ({ ...blank.items[0]!, id: `${blank.items[0]!.id}-${i}`, name: x.name, amount: moneyInput(x.amount) })),
    tax: extra(tax), tip: extra(tip), discount: extra(discount),
  };
  return withBill({
    ...draft, title: draft.title.trim() || words(r.merchant, 60) || "Bill", date: billDate(r.date, now) ?? draft.date,
    mode: "items", values: {}, scanned: { total },
  }, bill);
}

/** How the form compares with the total printed on the bill, in paise. Null if no total was read. */
export const offBy = (bill: BillDraft, total: number): number | null => (total ? runningTotal(bill) - total : null);
