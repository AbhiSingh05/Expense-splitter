import qrcode from "qrcode-generator";
import { useMemo, useState } from "react";
import { newId, today } from "../lib/draft";
import { formatMoney, parseMoney } from "../lib/money";
import type { Group, Payment } from "../lib/types";
import { isUpiId, upiLink } from "../lib/upi";
import { Avatar } from "./Avatar";
import { Dialog } from "./Dialog";

export interface UpiDraft { from: string; to: string; amount: string; upi: string }

/** One lakh rupees in paise: the usual limit for one person in a day. */
const DAY_LIMIT = 1e7;

function Qr({ text, label }: { text: string; label: string }) {
  const { size, path } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = "";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    return { size: n + 8, path: d };
  }, [text]);
  return <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges"><path d={path} /></svg>;
}

interface Props {
  draft: UpiDraft;
  group: Group;
  onChange: (d: UpiDraft) => void;
  onSave: (p: Payment) => void;
  onClose: () => void;
}

export function UpiDialog({ draft: d, group, onChange, onSave, onClose }: Props) {
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const set = (patch: Partial<UpiDraft>) => { setError(""); setCopied(""); onChange({ ...d, ...patch }); };
  const from = group.members.find((m) => m.id === d.from)!;
  const to = group.members.find((m) => m.id === d.to)!;
  const iPay = d.from === group.me, toMe = d.to === group.me;
  const payee = toMe ? "your" : `${to.name}'s`;
  const amount = parseMoney(d.amount);
  const link = amount && isUpiId(d.upi) ? upiLink(to, d.upi, amount, group.name) : null;

  const copy = async () => {
    try { await navigator.clipboard.writeText(d.upi.trim()); setCopied("UPI ID copied"); }
    catch { setCopied("Copying is blocked here. Select the ID above instead."); }
  };
  return (
    <Dialog title={iPay ? `Pay ${to.name}` : toMe ? `Collect from ${from.name}` : `${from.name} pays ${to.name}`} onClose={onClose}
      onSubmit={() => (amount ? onSave({ id: newId(), from: d.from, to: d.to, amount, date: today() }) : setError("Enter an amount above zero."))}
      footer={<>
        <p role="alert" className="error">{error}</p>
        <button className="main">Mark as paid</button>
      </>}>
      <label className="amount">
        <span>Amount</span>
        <b aria-hidden="true">₹</b>
        <input id="upi-amount" inputMode="decimal" autoComplete="off" value={d.amount} onChange={(e) => set({ amount: e.target.value })} />
      </label>
      <label>{toMe ? "Your UPI ID" : `UPI ID of ${to.name}`}
        <input id="upi-id" type="text" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="name@bank" value={d.upi}
          onChange={(e) => set({ upi: e.target.value })} />
      </label>
      {link ? (
        <div className="upi">
          <figure>
            <Qr text={link} label={`UPI QR code to pay ${formatMoney(amount!)} to ${d.upi.trim()}`} />
            <figcaption><Avatar members={group.members} id={to.id} /><b>{formatMoney(amount!)}</b></figcaption>
          </figure>
          <p>{iPay ? "Scan this with any UPI app on your phone." : `Ask ${from.name} to scan this with any UPI app.`} Check the name that the app shows before paying.</p>
          <div className="upi-actions">
            {iPay && <a className="open-app" href={link}>Open UPI app</a>}
            <button type="button" className="quiet" onClick={copy}>Copy UPI ID</button>
          </div>
          <p className="hint" role="status">{copied}</p>
          {amount! > DAY_LIMIT && <p className="warn">Most banks allow up to ₹1,00,000 a day by UPI. You may need to pay in parts.</p>}
          <p className="hint">Hisaab cannot see whether the money arrived. Check your UPI app, then mark it as paid.</p>
        </div>
      ) : <p className="hint">{!amount ? "Enter an amount to get a QR code."
        : d.upi.trim() ? "A UPI ID looks like name@bank."
        : `Enter ${payee} UPI ID to get a QR code. It is saved in this browser for next time.`}</p>}
    </Dialog>
  );
}
