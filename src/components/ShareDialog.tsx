import { useEffect, useMemo, useState } from "react";
import { asksOf, drawCard, payers, shareText } from "../lib/share";
import { formatMoney } from "../lib/money";
import type { Group } from "../lib/types";
import { isUpiId } from "../lib/upi";
import { Dialog } from "./Dialog";

interface Card { key: string; file: File; url: string }
interface Props { group: Group; taken: string[]; onUpi: (id: string, upi: string) => void; onClose: () => void }

const canCopy = () => typeof ClipboardItem !== "undefined" && !!navigator.clipboard?.write;

export function ShareDialog({ group, taken, onUpi, onClose }: Props) {
  const asks = useMemo(() => asksOf(group), [group]);
  const text = shareText(group, asks);
  const [cards, setCards] = useState<Card[]>([]);
  const [ids, setIds] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  // Payees who had no ID when this opened. Kept in the list while the ID is being typed.
  const [missing] = useState(() => [...new Map(asks.filter((a) => !a.link).map((a) => [a.to.id, a.to])).values()]);

  // Drawn in advance: a browser only lets a page share right after a tap.
  useEffect(() => {
    let on = true;
    const made: string[] = [];
    void Promise.all(asks.filter((a) => a.link).map(async (a, i): Promise<Card> => {
      const file = new File([await drawCard(group, a)], `upi-qr-${i + 1}.png`, { type: "image/png" });
      const url = URL.createObjectURL(file);
      made.push(url);
      return { key: a.key, file, url };
    })).then((c) => { if (on) setCards(c); }, () => { if (on) setError("The QR picture could not be made. You can still send the text."); });
    return () => { on = false; made.forEach((u) => URL.revokeObjectURL(u)); };
  }, [asks, group]);

  const ready = cards.length > 0 && cards.length === asks.filter((a) => a.link).length;
  const files = cards.map((c) => c.file);
  const phone = matchMedia("(pointer: coarse)").matches;
  const sheet = phone && ready && !!navigator.canShare?.({ files });
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(text)}`;

  const copy = async (card: Card) => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": card.file })]);
      setError("");
      setNote("QR picture copied. Paste it in the chat.");
      return true;
    } catch {
      setError("The picture could not be copied. Use Save instead, then attach it in WhatsApp.");
      return false;
    }
  };
  const send = async () => {
    setError("");
    if (sheet) {
      try { await navigator.share({ files, text }); onClose(); }
      catch (e) { if ((e as Error).name !== "AbortError") setError("Sharing did not work. Save the picture and attach it in WhatsApp."); }
      return;
    }
    if (ready && !phone && cards.length === 1 && canCopy() && !(await copy(cards[0]!))) return;
    if (ready && !phone && cards.length === 1 && canCopy()) setNote("QR picture copied. In WhatsApp, choose the chat and press Ctrl+V (⌘V on a Mac).");
    open(whatsapp, "_blank", "noopener");
  };

  return (
    <Dialog title="Send on WhatsApp" onClose={onClose} onSubmit={() => void send()} footer={<>
      <p role="alert" className="error">{error}</p>
      <button className="main">{!ready ? "Send text only" : sheet ? "Share QR and text" : !phone && cards.length === 1 && canCopy() ? "Copy QR and open WhatsApp" : "Open WhatsApp"}</button>
    </>}>
      {missing.map((m) => taken.includes(m.id)
        ? <p key={m.id} className="hint">{m.name} has not added a UPI ID yet, so there is no QR for them. They can add it under Edit group.</p> : (
        <label key={m.id}>{m.id === group.me ? "Your UPI ID" : `UPI ID of ${m.name}`}
          <input id={`share-${m.id}`} type="text" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="name@bank, needed for the QR"
            value={ids[m.id] ?? m.upi ?? ""} onChange={(e) => { setIds({ ...ids, [m.id]: e.target.value }); if (isUpiId(e.target.value)) onUpi(m.id, e.target.value.trim()); }} />
        </label>
      ))}
      <ul className="cards">
        {asks.filter((a) => a.link).map((a) => {
          const card = cards.find((c) => c.key === a.key);
          return (
            <li key={a.key}>
              {card ? <img src={card.url} width="720" height="1000" alt={`QR code: ${payers(a)} ${formatMoney(a.amount)}`} /> : <div className="blank" />}
              {card && !sheet && <p>
                {canCopy() && <button type="button" className="text" onClick={() => void copy(card)}>Copy</button>}
                <a className="text" href={card.url} download={card.file.name}>Save</a>
              </p>}
            </li>
          );
        })}
      </ul>
      <p className="hint good" role="status">{note}</p>
      <pre className="message">{text}</pre>
      {ready && <p className="hint">The QR and the text show the UPI ID to everyone in the chat.</p>}
    </Dialog>
  );
}
