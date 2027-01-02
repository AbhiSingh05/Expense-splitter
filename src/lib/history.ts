import type { Change } from "./changes";
import { formatMoney } from "./money";
import type { Expense, Group, Member, Payment } from "./types";

export type Kind = "start" | "join" | "add" | "edit" | "delete" | "paid" | "unpaid" | "claim" | "cancel" | "deny" | "object" | "withdraw" | "group";
/** One line of history. Names and amounts are kept as they read at the time. */
export interface Entry { at: number; kind: Kind; about?: string; id?: string; was?: [label: string, before: string, after: string][] }
export interface Line extends Entry { key: string; by: string; mine: boolean }

const short = (text: string) => (text.length > 60 ? `${text.slice(0, 59)}…` : text);
const nameFrom = (members: Member[]) => (id: string) => members.find((m) => m.id === id)?.name ?? "?";
const payLine = (p: Payment, name: (id: string) => string) => `${name(p.from)} to ${name(p.to)}, ${formatMoney(p.amount)}`;

function splitLine(e: Expense, name: (id: string) => string): string {
  const ids = Object.keys(e.split).sort();
  const how = { equal: "equally", exact: "by amounts", percent: "by percent", shares: "by shares", items: "by items" }[e.mode];
  return `${how}: ${ids.map(name).join(", ")}`;
}

/** What changed between two versions of an expense, in words. */
export function compare(a: Expense, b: Expense, name: (id: string) => string): NonNullable<Entry["was"]> {
  const rows: [string, string, string][] = [
    ["Amount", formatMoney(a.amount), formatMoney(b.amount)], ["Name", a.title, b.title], ["Paid by", name(a.paidBy), name(b.paidBy)],
    ["Date", a.date, b.date], ["Category", a.category, b.category], ["Split", splitLine(a, name), splitLine(b, name)],
  ];
  const out = rows.filter(([, x, y]) => x !== y).map(([l, x, y]): [string, string, string] => [l, short(x), short(y)]);
  const sorted = (e: Expense) => JSON.stringify(Object.entries(e.split).sort(([x], [y]) => (x < y ? -1 : 1)));
  if (!out.some(([l]) => l === "Split") && sorted(a) !== sorted(b)) out.push(["Split", "", "Shares changed"]);
  if (!out.length) out.push(["Details", "", "Small change"]);
  return out;
}

export function entriesFor(changes: Change[], before: Group | undefined, after: Group, at = Date.now()): Entry[] {
  const name = nameFrom([...after.members, ...(before?.members ?? [])]);
  return changes.flatMap((c): Entry[] => {
    if (c.kind === "expense") {
      const e = c.after ?? c.before!;
      const about = short(c.before && c.after ? e.title : `${e.title}, ${formatMoney(e.amount)}`);
      return [{ at, id: c.id, about, kind: !c.before ? "add" : c.after ? "edit" : "delete", ...(c.before && c.after && { was: compare(c.before, c.after, name) }) }];
    }
    if (c.kind === "payment") return [{ at, id: c.id, about: short(payLine(c.after ?? c.before!, name)), kind: c.after ? "paid" : "unpaid" }];
    const a = c.before, b = c.after;
    if (!a || !b) return [];
    const was: [string, string, string][] = a.name === b.name ? [] : [["Group name", short(a.name), short(b.name)]];
    for (const m of b.members) {
      const old = a.members.find((x) => x.id === m.id);
      if (!old) was.push(["Person", "", m.name]);
      else {
        if (old.name !== m.name) was.push(["Person", old.name, m.name]);
        if (old.upi !== m.upi) was.push([`UPI ID of ${m.name}`, old.upi ?? "", m.upi ?? "none"]);
      }
    }
    for (const m of a.members) if (!b.members.some((x) => x.id === m.id)) was.push(["Person", m.name, "removed"]);
    return was.length ? [{ at, kind: "group", was }] : [];
  });
}

export const paymentEntry = (kind: "claim" | "cancel" | "deny", p: Payment, members: Member[]): Entry =>
  ({ at: Date.now(), kind, id: p.id, about: short(payLine(p, nameFrom(members))) });

const VERB: Record<Kind, string> = {
  start: "switched on history", join: "joined the group", add: "added", edit: "changed", delete: "deleted", paid: "recorded a payment:",
  unpaid: "removed a payment:", claim: "says it was paid:", cancel: "took back:", deny: "says it has not arrived:",
  object: "objected to", withdraw: "removed the objection to", group: "changed the group",
};
export const verbOf = (e: Line) => (e.mine ? VERB[e.kind].replace(/^says /, "say ") : VERB[e.kind]);

/** Reads history from the group's document, newest first. Anything malformed is skipped. */
export function readHistory(log: unknown, me: string, name: (author: string) => string): Line[] {
  const out: Line[] = [];
  for (const [author, lines] of Object.entries((log ?? {}) as Record<string, Record<string, unknown>>)) {
    for (const [key, text] of Object.entries(lines ?? {})) {
      try {
        const e = JSON.parse(text as string) as Entry;
        if (!Number.isFinite(e.at) || !(e.kind in VERB) || (e.was && !e.was.every((r) => r.length === 3 && r.every((x) => typeof x === "string")))) continue;
        out.push({ ...e, about: typeof e.about === "string" ? e.about : undefined, key: `${author}.${key}`, by: name(author), mine: author === me });
      } catch { /* not a line of ours */ }
    }
  }
  return out.sort((a, b) => b.at - a.at || (a.key < b.key ? 1 : -1));
}
