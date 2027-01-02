import { billDraftFrom, billShares, blankBill, readBill, runningTotal, type BillDraft } from "./bill";
import { allocate, formatMoney, moneyInput, parseMoney } from "./money";
import { sharesOf } from "./ledger";
import { CATEGORIES, type Bill, type Category, type Expense, type Group, type Member, type SplitMode } from "./types";

/** The expense form as typed. Everything is text until it is saved. */
export interface ExpenseDraft {
  id: string | null;
  title: string;
  amount: string;
  date: string;
  category: Category;
  paidBy: string;
  mode: SplitMode;
  on: Record<string, boolean>;
  values: Record<string, string>;
  bill: BillDraft | null;
  /** Set when the items came from a photo: the total printed on the bill, or 0. */
  scanned?: { total: number };
}

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/** Local calendar date. toISOString() would give the wrong day early in the morning in India. */
export function today(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function blankDraft(group: Group): ExpenseDraft {
  return {
    id: null, title: "", amount: "", date: today(), category: CATEGORIES[0], paidBy: group.me,
    mode: "equal", on: Object.fromEntries(group.members.map((m) => [m.id, true])), values: {}, bill: null,
  };
}

export function draftFrom(e: Expense, members: Member[]): ExpenseDraft {
  return {
    id: e.id, title: e.title, amount: moneyInput(e.amount), date: e.date, category: e.category,
    paidBy: e.paidBy, mode: e.mode,
    on: Object.fromEntries(members.map((m) => [m.id, m.id in e.split])),
    bill: e.bill ? billDraftFrom(e.bill) : null,
    values: e.mode === "equal" || e.mode === "items" ? {} : Object.fromEntries(Object.entries(e.split).map(
      ([id, v]) => [id, e.mode === "shares" ? String(v) : moneyInput(v)])),
  };
}

/** In an item bill the amount is not typed: it follows the items. */
export const withBill = (d: ExpenseDraft, bill: BillDraft): ExpenseDraft => {
  const total = runningTotal(bill);
  return { ...d, bill, amount: total ? moneyInput(total) : "" };
};

/** Switching the split type starts from an even split, so the form is valid right away. */
export function changeMode(d: ExpenseDraft, mode: SplitMode, members: Member[]): ExpenseDraft {
  if (mode === "items") return withBill({ ...d, mode, values: {} }, d.bill ?? blankBill(members));
  const ids = members.filter((m) => d.on[m.id]).map((m) => m.id);
  const even = (total: number) => allocate(total, ids.map(() => 1)).map(moneyInput);
  const values = mode === "equal" ? [] : mode === "shares" ? ids.map(() => "1")
    : even(mode === "percent" ? 10000 : parseMoney(d.amount) ?? 0);
  return { ...d, mode, values: Object.fromEntries(values.map((v, i) => [ids[i]!, v])) };
}

export type SplitResult =
  | { ok: true; split: Record<string, number>; shares: Record<string, number>; amount: number; bill?: Bill }
  | { ok: false; error: string };

export function readSplit(d: ExpenseDraft, members: Member[]): SplitResult {
  const fail = (error: string): SplitResult => ({ ok: false, error });
  if (d.mode === "items") {
    const r = readBill(d.bill ?? blankBill(members), members);
    if (!r.ok) return r;
    const { amount, split } = billShares(r.bill);
    return { ok: true, split, shares: split, amount, bill: r.bill };
  }
  const amount = parseMoney(d.amount);
  if (!amount) return fail("Enter an amount above zero, such as 1250 or 1250.50.");
  const split: Record<string, number> = {};
  for (const m of members) {
    if (!d.on[m.id]) continue;
    if (d.mode === "equal") { split[m.id] = 1; continue; }
    const text = (d.values[m.id] ?? "").trim();
    const value = text === "" ? 0
      : d.mode === "shares" ? (/^\d{1,3}$/.test(text) ? Number(text) : null) : parseMoney(text);
    if (value === null) return fail(`Check the number for ${m.name}.`);
    if (value > 0) split[m.id] = value;
  }
  if (!Object.keys(split).length) return fail("Choose at least one person to split with.");
  const sum = Object.values(split).reduce((a, b) => a + b, 0);
  if (d.mode === "exact" && sum !== amount) {
    return fail(sum < amount ? `${formatMoney(amount - sum)} still to assign.` : `${formatMoney(sum - amount)} too much assigned.`);
  }
  if (d.mode === "percent" && sum !== 10000) {
    return fail(sum < 10000 ? `${moneyInput(10000 - sum)}% still to assign.` : `${moneyInput(sum - 10000)}% too much assigned.`);
  }
  return { ok: true, split, amount, shares: sharesOf({ amount, mode: d.mode, split }) };
}

export function toExpense(d: ExpenseDraft, members: Member[]): { ok: true; expense: Expense } | { ok: false; error: string } {
  if (!d.title.trim()) return { ok: false, error: "Say what the expense was for." };
  const result = readSplit(d, members);
  if (!result.ok) return result;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return { ok: false, error: "Choose a date." };
  return {
    ok: true,
    expense: {
      id: d.id ?? newId(), title: d.title.trim(), amount: result.amount, paidBy: d.paidBy,
      date: d.date, category: d.category, mode: d.mode, split: result.split, ...(result.bill && { bill: result.bill }),
    },
  };
}
