import { allocate, formatMoney, MAX_PAISE, moneyInput, parseMoney } from "./money";
import type { Bill, Member } from "./types";

/** Tax, tip or discount as typed: rupees, or a percent of the items. */
export interface Extra { value: string; percent: boolean }
export interface ItemDraft { id: string; name: string; amount: string; who: string[] }
export interface BillDraft { items: ItemDraft[]; tax: Extra; tip: Extra; discount: Extra }

/**
 * What each person owes for a bill. Items are shared by the people who had them. Tax, tip and
 * discount follow in proportion, so someone who ordered twice as much pays twice the tax.
 */
export function billShares(bill: Bill): { amount: number; split: Record<string, number> } {
  const had = new Map<string, number>();
  let amount = bill.tax + bill.tip - bill.discount;
  for (const item of bill.items) {
    amount += item.amount;
    const parts = allocate(item.amount, item.who.map(() => 1));
    item.who.forEach((id, i) => had.set(id, (had.get(id) ?? 0) + parts[i]!));
  }
  const ids = [...had.keys()];
  const parts = allocate(Math.max(0, amount), ids.map((id) => had.get(id)!));
  return { amount, split: Object.fromEntries(ids.map((id, i) => [id, parts[i]!] as const).filter(([, v]) => v > 0)) };
}

let count = 0;
export const blankItem = (members: Member[]): ItemDraft =>
  ({ id: `i${Date.now().toString(36)}${count++}`, name: "", amount: "", who: members.map((m) => m.id) });
const blankExtra = (): Extra => ({ value: "", percent: false });
export const blankBill = (members: Member[]): BillDraft =>
  ({ items: [blankItem(members)], tax: blankExtra(), tip: blankExtra(), discount: blankExtra() });

export function billDraftFrom(bill: Bill): BillDraft {
  const extra = (paise: number): Extra => ({ value: paise ? moneyInput(paise) : "", percent: false });
  return {
    items: bill.items.map((x) => ({ ...blankItem([]), name: x.name, amount: moneyInput(x.amount), who: [...x.who] })),
    tax: extra(bill.tax), tip: extra(bill.tip), discount: extra(bill.discount),
  };
}

/** Paise for an extra. Null if it cannot be read. */
function readExtra(extra: Extra, base: number): number | null {
  if (!extra.value.trim()) return 0;
  const value = parseMoney(extra.value);
  if (value === null || !extra.percent) return value;
  return value <= 10000 ? Math.round((base * value) / 10000) : null;
}

/** Percentages: discount and tip are on the items, tax is on what is left after the discount. */
function extrasOf(d: BillDraft, items: number) {
  const discount = readExtra(d.discount, items);
  return { discount, tip: readExtra(d.tip, items), tax: readExtra(d.tax, Math.max(0, items - (discount ?? 0))) };
}

const isBlank = (x: ItemDraft) => !x.name.trim() && !x.amount.trim();

/** Running total while typing. Parts that cannot be read yet count as zero. */
export function runningTotal(d: BillDraft): number {
  const items = d.items.reduce((sum, x) => sum + (parseMoney(x.amount) ?? 0), 0);
  const { tax, tip, discount } = extrasOf(d, items);
  return Math.max(0, items + (tax ?? 0) + (tip ?? 0) - (discount ?? 0));
}

export function readBill(d: BillDraft, members: Member[]): { ok: true; bill: Bill } | { ok: false; error: string } {
  const fail = (error: string) => ({ ok: false as const, error });
  const rows = d.items.filter((x) => !isBlank(x));
  if (!rows.length) return fail("Add the first item and its price.");
  const items: Bill["items"] = [];
  for (const [i, row] of rows.entries()) {
    const name = row.name.trim() || `Item ${i + 1}`;
    const amount = parseMoney(row.amount);
    if (!amount) return fail(`Enter the price of ${name}.`);
    const who = members.filter((m) => row.who.includes(m.id)).map((m) => m.id);
    if (!who.length) return fail(`Choose who had ${name}.`);
    items.push({ name, amount, who });
  }
  const sum = items.reduce((a, x) => a + x.amount, 0);
  const { tax, tip, discount } = extrasOf(d, sum);
  if (tax === null) return fail("Check the tax.");
  if (tip === null) return fail("Check the tip.");
  if (discount === null) return fail("Check the discount.");
  const total = sum + tax + tip - discount;
  if (total <= 0) return fail("The discount is as large as the bill.");
  if (total > MAX_PAISE) return fail(`A bill can be up to ${formatMoney(MAX_PAISE)}.`);
  return { ok: true, bill: { items, tax, tip, discount } };
}
