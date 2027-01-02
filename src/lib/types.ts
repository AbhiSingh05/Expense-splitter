export const CATEGORIES = ["Food", "Travel", "Stay", "Shopping", "Fun", "Other"] as const;
export type Category = (typeof CATEGORIES)[number];

export const SPLIT_MODES = ["equal", "exact", "percent", "shares", "items"] as const;
export type SplitMode = (typeof SPLIT_MODES)[number];

export interface Member { id: string; name: string; upi?: string }

/** A bill split by item. All amounts are in paise. */
export interface Bill {
  items: { name: string; amount: number; who: string[] }[];
  tax: number;
  tip: number;
  discount: number;
}

/** All money is stored in paise (integers), never in decimal rupees. */
export interface Expense {
  id: string;
  title: string;
  amount: number;
  paidBy: string;
  date: string;
  category: Category;
  mode: SplitMode;
  /** equal: 1 each. shares: weights. percent: hundredths of a percent. exact and items: paise. */
  split: Record<string, number>;
  /** Only for mode "items": what the split was worked out from. */
  bill?: Bill;
}

/** claim: the id of the "I have paid" that this answers. denied: the answer was no, so it never counts.
 * ref is the 12-digit UPI transaction number, when the person entered it. */
export interface Payment { id: string; from: string; to: string; amount: number; date: string; ref?: string; claim?: string; denied?: boolean }

export interface Group {
  id: string;
  name: string;
  me: string;
  members: Member[];
  expenses: Expense[];
  payments: Payment[];
}

export interface State { groups: Group[]; active: string }
