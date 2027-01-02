import type { Expense } from "./types";

/** What is stored: one objection per person per expense, next to that person's own expenses. */
export interface ObjectionRecord { id: string; objection: { to: string; reason: string; print: string } }
export interface Objection { by: string; mine: boolean; reason: string; /** The expense was edited after this was written. */ changed: boolean }

export const REASONS = ["I was not there", "Wrong amount", "Already added", "Wrong people"] as const;
export const MAX_REASON = 140;

export const objectionId = (expense: string) => `no~${expense}`;
export const isObjection = (r: unknown): r is ObjectionRecord => {
  const o = (r as Partial<ObjectionRecord> | null)?.objection;
  return !!o && typeof o.to === "string" && typeof o.reason === "string" && typeof o.print === "string";
};

/** Short fingerprint of everything that matters in an expense, to notice a later edit. */
export function printOf(e: Expense): string {
  const sorted = Object.entries(e.split).sort(([a], [b]) => (a < b ? -1 : 1));
  let h = 5381;
  for (const c of JSON.stringify([e.title, e.amount, e.paidBy, e.date, e.category, e.mode, sorted])) h = (Math.imul(h, 33) ^ c.codePointAt(0)!) >>> 0;
  return h.toString(36);
}

export function groupObjections(records: (ObjectionRecord & { author: string })[], expenses: Expense[], me: string, name: (author: string) => string) {
  const out: Record<string, Objection[]> = {};
  for (const { objection: o, author } of records) {
    const expense = expenses.find((e) => e.id === o.to);
    if (!expense) continue; // it was deleted, so there is nothing left to object to
    (out[o.to] ??= []).push({ by: name(author), mine: author === me, reason: o.reason.slice(0, MAX_REASON), changed: printOf(expense) !== o.print });
  }
  return out;
}
