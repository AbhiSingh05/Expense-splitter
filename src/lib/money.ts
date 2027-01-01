/** 10 crore rupees, in paise. Keeps every calculation inside safe integers. */
export const MAX_PAISE = 1e10;

/** Reads "1,250.50" as 125050 paise. Returns null for anything that is not a clean amount. */
export function parseMoney(text: string): number | null {
  const clean = text.replace(/[₹,\s]/g, "");
  if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(clean)) return null;
  const [rupees = "", paise = ""] = clean.split(".");
  const value = Number(rupees || 0) * 100 + Number(paise.padEnd(2, "0"));
  return value <= MAX_PAISE ? value : null;
}

export function formatMoney(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

/** Paise as plain text for an input box. */
export const moneyInput = (paise: number) =>
  paise % 100 ? (paise / 100).toFixed(2) : String(paise / 100);

/**
 * Divides an amount by weight without losing a paisa: everyone gets the rounded-down
 * share, then leftover paise go to the largest remainders.
 */
export function allocate(amount: number, weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return weights.map(() => 0);
  // BigInt, because amount × weight can pass the safe integer limit when the weights are paise too.
  const whole = BigInt(total);
  const products = weights.map((w) => BigInt(amount) * BigInt(w));
  const parts = products.map((p) => Number(p / whole));
  const remainders = products.map((p, i) => ({ i, rest: Number(p % whole) }));
  remainders.sort((a, b) => b.rest - a.rest || a.i - b.i);
  let left = amount - parts.reduce((a, b) => a + b, 0);
  for (const { i } of remainders) {
    if (left-- <= 0) break;
    parts[i]!++;
  }
  return parts;
}
