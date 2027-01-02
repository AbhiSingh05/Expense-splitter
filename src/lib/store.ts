import { today } from "./draft";
import { billShares } from "./bill";
import { balancesOf, settle } from "./ledger";
import { formatMoney } from "./money";
import { CATEGORIES, SPLIT_MODES, type Category, type Expense, type Group, type Payment, type State } from "./types";

export const KEY = "hisaab.v1";

/**
 * The sample groups that every new browser used to start with. People may still have them, so the app goes on
 * labelling them, and leaves them behind when someone signs in. The tests use them too.
 */
export function sampleState(now = new Date()): State {
  const day = (back: number) => today(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back));
  const all = { you: 1, p2: 1, p3: 1, p4: 1 };
  const e = (id: string, title: string, rupees: number, paidBy: string, back: number, category: Category,
    extra: Partial<Expense> = {}): Expense =>
    ({ id, title, amount: rupees * 100, paidBy, date: day(back), category, mode: "equal", split: all, ...extra });
  return {
    active: "goa",
    groups: [
      {
        id: "goa", name: "Goa weekend", me: "you",
        members: [
          { id: "you", name: "You" }, { id: "p2", name: "Person 2" },
          { id: "p3", name: "Person 3" }, { id: "p4", name: "Person 4" },
        ],
        expenses: [
          e("s1", "Beach house, 2 nights", 12800, "p2", 4, "Stay"),
          e("s2", "Cab from airport", 1850, "you", 4, "Travel"),
          e("s3", "Seafood dinner", 4260, "you", 3, "Food", { mode: "shares", split: { you: 1, p2: 1, p3: 2 } }),
          e("s4", "Scooter rental", 2400, "p3", 3, "Travel"),
          e("s5", "Kayaking", 3600, "p4", 2, "Fun", { split: { you: 1, p2: 1, p4: 1 } }),
          e("s6", "Breakfast and coffee", 1130, "you", 1, "Food"),
        ],
        payments: [{ id: "p1", from: "p3", to: "p2", amount: 200000, date: day(1) }],
      },
      {
        id: "flat", name: "Flat 302", me: "you",
        members: [{ id: "you", name: "You" }, { id: "p2", name: "Person 2" }, { id: "p3", name: "Person 3" }],
        expenses: [
          e("f1", "Electricity bill", 2340, "p2", 6, "Other", { split: { you: 1, p2: 1, p3: 1 } }),
          e("f2", "Groceries", 1765, "you", 2, "Food", { split: { you: 1, p2: 1, p3: 1 } }),
        ],
        payments: [],
      },
    ],
  };
}

/** The first version's sample groups had real-looking names. Any still unchanged become defaults. */
const OLD_SAMPLE: Record<string, [string, string]> = {
  neha: ["Neha", "Person 2"], kabir: ["Kabir", "Person 3"], meera: ["Meera", "Person 4"],
  arjun: ["Arjun", "Person 2"], sana: ["Sana", "Person 3"],
};
export function withDefaultNames(state: State): State {
  const rename = (g: Group): Group => ({
    ...g,
    members: g.members.map((m) => {
      const [old, name] = OLD_SAMPLE[m.id] ?? [];
      return name && m.name === old && !g.members.some((x) => x.name === name) ? { ...m, name } : m;
    }),
  });
  return { ...state, groups: state.groups.map((g) => (g.id === "goa" || g.id === "flat" ? rename(g) : g)) };
}

const isAmount = (v: unknown) => Number.isSafeInteger(v) && (v as number) > 0;

const isCount = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 0;

/** An item bill must be complete and still give the saved split. */
function billMatches({ bill, amount, split }: Expense, ids: Set<string>): boolean {
  if (!bill || !bill.items.length || ![bill.tax, bill.tip, bill.discount].every(isCount)) return false;
  if (!bill.items.every((x) => typeof x.name === "string" && isAmount(x.amount) && x.who.length > 0 && x.who.every((id) => ids.has(id)))) return false;
  const worked = billShares(bill);
  return worked.amount === amount && Object.keys(worked.split).length === Object.keys(split).length
    && Object.entries(worked.split).every(([id, v]) => split[id] === v);
}

/** Exact and percent splits must match the amount, or balances would stop adding up to zero. */
const addsUp = (e: Expense, ids: Set<string>) => e.mode === "items" ? billMatches(e, ids) : e.mode === "equal" || e.mode === "shares"
  || Object.values(e.split).reduce((a, b) => a + b, 0) === (e.mode === "exact" ? e.amount : 10000);

export function isExpense(e: Expense, ids: Set<string>): boolean {
  try {
    return typeof e.id === "string" && typeof e.title === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && isAmount(e.amount)
      && ids.has(e.paidBy) && CATEGORIES.includes(e.category) && SPLIT_MODES.includes(e.mode)
      && Object.keys(e.split).length > 0 && Object.entries(e.split).every(([id, v]) => ids.has(id) && isAmount(v))
      && addsUp(e, ids);
  } catch { return false; }
}

export const isPayment = (p: Payment, ids: Set<string>): boolean => typeof p.id === "string" && ids.has(p.from) && ids.has(p.to)
  && isAmount(p.amount) && typeof p.date === "string" && (p.ref === undefined || typeof p.ref === "string");

function isGroup(g: Group): boolean {
  const ids = new Set(g.members.map((m) => m.id));
  return typeof g.id === "string" && typeof g.name === "string" && ids.has(g.me)
    && g.members.every((m) => typeof m.id === "string" && typeof m.name === "string" && (m.upi === undefined || typeof m.upi === "string"))
    && g.expenses.every((e) => isExpense(e, ids)) && g.payments.every((p) => isPayment(p, ids));
}

/** Saved text back to state. Null if it is missing or damaged. */
export function parseState(text: string | null): State | null {
  try {
    const s = JSON.parse(text ?? "") as State;
    return Array.isArray(s.groups) && s.groups.every(isGroup) ? s : null;
  } catch {
    return null;
  }
}

export function load(): State {
  try {
    const text = localStorage.getItem(KEY);
    const state = parseState(text);
    if (state) return withDefaultNames(state);
    if (text) localStorage.setItem(`${KEY}.damaged`, text); // keep it, so nothing is lost for good
  } catch { /* storage is blocked */ }
  return { groups: [], active: "" };
}

export function save(state: State): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function summaryText(group: Group): string {
  const name = (id: string) => group.members.find((m) => m.id === id)?.name ?? "?";
  const total = group.expenses.reduce((sum, e) => sum + e.amount, 0);
  const transfers = settle(balancesOf(group));
  return [
    `${group.name}: ${formatMoney(total)} spent`,
    ...(transfers.length ? transfers.map((t) => `${name(t.from)} → ${name(t.to)}: ${formatMoney(t.amount)}`) : ["All settled."]),
  ].join("\n");
}
