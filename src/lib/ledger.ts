import { allocate } from "./money";
import type { Expense, Group } from "./types";

export interface Transfer { from: string; to: string; amount: number }

/** What each person owes for one expense, in paise. Always adds up to the amount. */
export function sharesOf(expense: Pick<Expense, "amount" | "mode" | "split">): Record<string, number> {
  const ids = Object.keys(expense.split);
  if (expense.mode === "exact" || expense.mode === "items") return { ...expense.split };
  const parts = allocate(expense.amount, ids.map((id) => expense.split[id]!));
  return Object.fromEntries(ids.map((id, i) => [id, parts[i]!]));
}

/** Positive: gets money back. Negative: owes. The balances always add up to zero. */
export function balancesOf(group: Group): Record<string, number> {
  const net: Record<string, number> = Object.fromEntries(group.members.map((m) => [m.id, 0]));
  const add = (id: string, amount: number) => { net[id] = (net[id] ?? 0) + amount; };
  for (const e of group.expenses) {
    add(e.paidBy, e.amount);
    for (const [id, share] of Object.entries(sharesOf(e))) add(id, -share);
  }
  for (const p of group.payments) {
    add(p.from, p.amount);
    add(p.to, -p.amount);
  }
  return net;
}

/**
 * Turns balances into a short list of payments. Equal and opposite balances are paired
 * first, then the biggest debtor pays the biggest creditor. Each payment clears at least
 * one person, so n people never need more than n - 1 payments. It is not always the
 * mathematical minimum: that problem is NP-hard.
 */
export function settle(balances: Record<string, number>): Transfer[] {
  const people = Object.entries(balances).map(([id, amount]) => ({ id, amount }));
  const transfers: Transfer[] = [];
  const pay = (debtor: { id: string; amount: number }, creditor: { id: string; amount: number }) => {
    const amount = Math.min(-debtor.amount, creditor.amount);
    transfers.push({ from: debtor.id, to: creditor.id, amount });
    debtor.amount += amount;
    creditor.amount -= amount;
  };
  for (const debtor of people) {
    if (debtor.amount >= 0) continue;
    const match = people.find((p) => p.amount === -debtor.amount);
    if (match) pay(debtor, match);
  }
  for (;;) {
    people.sort((a, b) => a.amount - b.amount);
    const debtor = people[0], creditor = people[people.length - 1];
    if (!debtor || !creditor || debtor.amount >= 0 || creditor.amount <= 0) break;
    pay(debtor, creditor);
  }
  return transfers.sort((a, b) => b.amount - a.amount);
}

/** People who appear in any record cannot be removed without changing old sums. */
export function isUsed(group: Group, id: string): boolean {
  return group.expenses.some((e) => e.paidBy === id || id in e.split || e.bill?.items.some((x) => x.who.includes(id)))
    || group.payments.some((p) => p.from === id || p.to === id);
}
