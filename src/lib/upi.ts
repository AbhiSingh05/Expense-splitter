import type { Member } from "./types";

/** name@bank, such as asha@okaxis or 9000000000@upi. Checks the shape, not that it exists. */
export const isUpiId = (text: string) => /^[a-z0-9][a-z0-9._-]{1,255}@[a-z][a-z0-9]{1,63}$/i.test(text.trim());

/** Finds the 12-digit transaction number (UTR) in what was typed, or in a pasted bank message. */
export const findRef = (text: string) => /(?<!\d)\d{12}(?!\d)/.exec(text.replace(/(?<=\d) (?=\d{4}(?!\d))/g, ""))?.[0] ?? null;

/** UPI apps are strict about these fields, so keep plain letters, digits and spaces. */
const plain = (text: string, max: number) => text.replace(/[^a-z0-9 ]/gi, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();

/** Standard UPI payment link. Phones open it in a UPI app, and the same text goes in the QR code. */
export function upiLink(to: Pick<Member, "name">, upiId: string, paise: number, note: string): string {
  const id = upiId.trim();
  const named = !/^(you|person \d+)$/i.test(to.name.trim()); // a default name would mislead the payer
  const fields = {
    pn: (named && plain(to.name, 50)) || id,
    am: `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, "0")}`,
    cu: "INR",
    tn: plain(note, 50) || "Hisaab",
  };
  return `upi://pay?pa=${id}&${Object.entries(fields).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}`;
}
