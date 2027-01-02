import { balancesOf, settle } from "./ledger";
import { formatMoney } from "./money";
import { qrSquares } from "./qr";
import type { Group, Member } from "./types";
import { isUpiId, upiLink } from "./upi";

/** One QR code: everyone who owes the same person the same amount can use the same one. */
export interface Ask { key: string; to: Member; amount: number; from: Member[]; link: string | null }

export function asksOf(group: Group): Ask[] {
  const member = (id: string) => group.members.find((m) => m.id === id)!;
  const asks = new Map<string, Ask>();
  for (const t of settle(balancesOf(group))) {
    const key = `${t.to}-${t.amount}`, to = member(t.to);
    const ask = asks.get(key) ?? { key, to, amount: t.amount, from: [], link: to.upi && isUpiId(to.upi) ? upiLink(to, to.upi, t.amount, group.name) : null };
    ask.from.push(member(t.from));
    asks.set(key, ask);
  }
  return [...asks.values()];
}

export const payers = (ask: Ask) =>
  `${new Intl.ListFormat("en-IN").format(ask.from.map((m) => m.name))} ${ask.from.length > 1 ? "pay" : "pays"} ${ask.to.name}`;

const FONT = '"Anek Latin", "Noto Sans", system-ui, sans-serif';
const W = 720, H = 1000;

/** Splits text into lines that fit. Whatever does not fit in the last line ends with "…". */
function wrap(c: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && c.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
  }
  lines.push(line);
  const kept = lines.slice(0, max);
  if (lines.length > max) kept[max - 1] += " …";
  return kept.map((l) => {
    if (c.measureText(l).width <= width) return l;
    let cut = [...l];
    while (cut.length && c.measureText(`${cut.join("")}…`).width > width) cut = cut.slice(0, -1);
    return `${cut.join("")}…`;
  });
}

/** Draws the picture that goes to WhatsApp. One QR code each, so a scanner can never pick the wrong one. */
export async function drawCard(group: Group, ask: Ask): Promise<Blob> {
  await Promise.allSettled([`700 40px ${FONT}`, `400 30px ${FONT}`].map((f) => document.fonts.load(f)));
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const c = canvas.getContext("2d")!;
  const text = (s: string, y: number, font: string, colour: string) => { c.font = `${font} ${FONT}`; c.fillStyle = colour; c.fillText(s, W / 2, y); };
  c.fillStyle = "#a8182b";
  c.fillRect(0, 0, W, H);
  c.textAlign = "center";
  c.font = `700 34px ${FONT}`;
  text(wrap(c, group.name, W - 100, 1)[0]!, 66, "700 34px", "#ffb71b");
  c.font = `600 32px ${FONT}`;
  const lines = wrap(c, payers(ask), W - 90, 2);
  lines.forEach((l, i) => text(l, (lines.length > 1 ? 114 : 132) + i * 40, "600 32px", "#fff"));
  text(formatMoney(ask.amount) + (ask.from.length > 1 ? " each" : ""), 242, "800 72px", "#ffb71b");
  const squares = qrSquares(ask.link!);
  const unit = Math.floor(580 / (squares.length + 8));
  const size = unit * (squares.length + 8), left = (W - size) / 2, top = 284;
  c.fillStyle = "#fff";
  c.beginPath();
  c.roundRect(left, top, size, size, 20);
  c.fill();
  c.fillStyle = "#000";
  squares.forEach((row, y) => row.forEach((dark, x) => { if (dark) c.fillRect(left + (x + 4) * unit, top + (y + 4) * unit, unit, unit); }));
  c.font = `600 30px ${FONT}`;
  text(wrap(c, ask.to.upi!, W - 80, 1)[0]!, 912, "600 30px", "#fff");
  text("Scan with any UPI app. Check the name before paying.", 958, "400 25px", "#f6c3c9");
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no image"))), "image/png"));
}

export function shareText(group: Group, asks: Ask[]): string {
  const total = group.expenses.reduce((sum, e) => sum + e.amount, 0);
  const ids = [...new Map(asks.filter((a) => a.link).map((a) => [a.to.id, `${a.to.name} UPI: ${a.to.upi}`])).values()];
  return [
    `${group.name}: ${formatMoney(total)} spent`,
    ...asks.flatMap((a) => a.from.map((f) => `${f.name} → ${a.to.name}: ${formatMoney(a.amount)}`)),
    ...(ids.length ? ["", ...ids] : []),
  ].join("\n");
}
