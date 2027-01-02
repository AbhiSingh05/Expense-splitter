import { useEffect, useMemo, useRef, useState } from "react";
import { newId, today } from "../lib/draft";
import { formatMoney, parseMoney } from "../lib/money";
import { canMove } from "../lib/motion";
import { qrSquares } from "../lib/qr";
import type { Group, Payment } from "../lib/types";
import { findRef, isUpiId, upiLink } from "../lib/upi";
import { Avatar } from "./Avatar";
import { Dialog } from "./Dialog";

export interface UpiDraft { from: string; to: string; amount: string; upi: string }

/** One lakh rupees in paise: the usual limit for one person in a day. */
const DAY_LIMIT = 1e7;

function Qr({ text, label }: { text: string; label: string }) {
  const { size, path } = useMemo(() => {
    const squares = qrSquares(text);
    const path = squares.map((row, y) => row.map((dark, x) => (dark ? `M${x + 4} ${y + 4}h1v1h-1z` : "")).join("")).join("");
    return { size: squares.length + 8, path };
  }, [text]);
  return <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges"><path d={path} /></svg>;
}

interface Props {
  draft: UpiDraft;
  group: Group;
  /** People with their own account. Only they can change their UPI ID. */
  taken: string[];
  /** The receiver has an account, so this payment waits for them to confirm it. */
  asks: boolean;
  onChange: (d: UpiDraft) => void;
  /** Records the payment but leaves the dialog open, so it can show the receipt. */
  onRecord: (p: Payment) => void;
  onClose: (recorded: boolean) => void;
}

/** scan: QR code. confirm: did it go through? saving and done: after the person says yes. */
type Stage = "scan" | "confirm" | "saving" | "done";

export function UpiDialog({ draft: d, group, taken, asks, onChange, onRecord, onClose }: Props) {
  const [stage, setStage] = useState<Stage>("scan");
  const [refText, setRefText] = useState("");
  const [receipt, setReceipt] = useState<{ payment: Payment; time: string } | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const left = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const set = (patch: Partial<UpiDraft>) => { setError(""); setCopied(""); onChange({ ...d, ...patch }); };
  const from = group.members.find((m) => m.id === d.from)!;
  const to = group.members.find((m) => m.id === d.to)!;
  const iPay = d.from === group.me, toMe = d.to === group.me;
  const theirs = taken.includes(d.to) && !!to.upi;
  const payee = toMe ? "your" : `${to.name}'s`;
  const amount = parseMoney(d.amount);
  const link = amount && isUpiId(d.upi) ? upiLink(to, d.upi, amount, group.name) : null;

  // Coming back from the UPI app is the one sign a web page gets, so ask then.
  useEffect(() => {
    const back = () => {
      if (document.visibilityState !== "visible" || !left.current) return;
      left.current = false;
      setStage((s) => (s === "scan" ? "confirm" : s));
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);
  useEffect(() => {
    if (stage === "confirm") box.current?.querySelector("input")?.focus();
    if (stage !== "saving") return;
    const timer = setTimeout(() => setStage("done"), canMove() ? 1300 : 0);
    return () => clearTimeout(timer);
  }, [stage]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(d.upi.trim()); setCopied("UPI ID copied"); }
    catch { setCopied("Copying is blocked here. Select the ID above instead."); }
  };
  const confirm = () => {
    const ref = findRef(refText);
    if (refText.trim() && !ref) return setError("A UPI transaction number has 12 digits. You can also leave it empty.");
    if (ref && group.payments.some((p) => p.ref === ref)) return setError("This transaction number is already recorded in this group.");
    const payment: Payment = { id: newId(), from: d.from, to: d.to, amount: amount!, date: today(), ...(ref && { ref }) };
    setReceipt({ payment, time: new Date().toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) });
    onRecord(payment);
    setStage("saving");
  };
  const submit = () => {
    if (stage === "done") return onClose(true);
    if (stage === "confirm") return confirm();
    if (stage === "scan") return amount ? setStage("confirm") : setError("Enter an amount above zero.");
  };

  return (
    <Dialog title={iPay ? `Pay ${to.name}` : toMe ? `Collect from ${from.name}` : `${from.name} pays ${to.name}`}
      onClose={() => onClose(!!receipt)} onSubmit={submit}
      footer={<>
        <p role="alert" className="error">{error}</p>
        {stage === "confirm" && <button type="button" className="quiet" onClick={() => { setError(""); setStage("scan"); }}>Not yet</button>}
        {stage === "scan" && <button className="main">Payment done</button>}
        {stage === "confirm" && <button className="main">{toMe ? "Yes, I got it" : "Yes, it is paid"}</button>}
        {stage === "saving" && <button className="main" disabled>Recording…</button>}
        {stage === "done" && <button className="main paid-main">{asks ? "Done" : "Already paid. Close"}</button>}
      </>}>
      {stage === "scan" && <>
        <label className="amount">
          <span>Amount</span>
          <b aria-hidden="true">₹</b>
          <input id="upi-amount" inputMode="decimal" autoComplete="off" value={d.amount} onChange={(e) => set({ amount: e.target.value })} />
        </label>
        <label>{toMe ? "Your UPI ID" : `UPI ID of ${to.name}`}
          <input id="upi-id" type="text" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="name@bank" value={d.upi} readOnly={theirs}
            onChange={(e) => set({ upi: e.target.value })} />
          {theirs && <span className="hint">Set by {to.name}. Only they can change it.</span>}
        </label>
        {link ? (
          <div className="upi">
            <figure>
              <Qr text={link} label={`UPI QR code to pay ${formatMoney(amount!)} to ${d.upi.trim()}`} />
              <figcaption><Avatar members={group.members} id={to.id} /><b>{formatMoney(amount!)}</b></figcaption>
            </figure>
            <p>{iPay ? "Scan this with any UPI app on your phone." : `Ask ${from.name} to scan this with any UPI app.`} Check the name that the app shows before paying.</p>
            <div className="upi-actions">
              {iPay && <a className="open-app" href={link} onClick={() => { left.current = true; }}>Open UPI app</a>}
              <button type="button" className="quiet" onClick={copy}>Copy UPI ID</button>
            </div>
            <p className="hint" role="status">{copied}</p>
            {amount! > DAY_LIMIT && <p className="warn">Most banks allow up to ₹1,00,000 a day by UPI. You may need to pay in parts.</p>}
            <p className="hint">UPI does not tell Hisaab when the money moves. After paying, press “Payment done”.</p>
          </div>
        ) : <p className="hint">{!amount ? "Enter an amount to get a QR code."
          : d.upi.trim() ? "A UPI ID looks like name@bank."
          : `Enter ${payee} UPI ID to get a QR code. ${taken.includes(d.to) ? `${to.name} can also add it under Edit group, so it is there for everyone.` : "It is saved for next time."}`}</p>}
      </>}
      {stage === "confirm" && (
        <div className="confirm" ref={box}>
          <p className="big">{toMe ? `Did ${formatMoney(amount!)} reach your account?` : `Did the ${formatMoney(amount!)} payment go through?`}</p>
          <p className="hint">{toMe ? "Check your bank message or UPI app first. A screenshot from the payer is not proof." : "Check that your UPI app shows it as successful."}</p>
          <label>Transaction number (optional)
            <input id="upi-ref" inputMode="text" autoComplete="off" maxLength={600} placeholder="12 digits, or paste the bank message" value={refText}
              onChange={(e) => { setError(""); setRefText(findRef(e.target.value) ?? e.target.value); }} />
          </label>
          <p className="hint">In your UPI app, open the payment and look for UTR or UPI transaction ID.</p>
        </div>
      )}
      {(stage === "saving" || stage === "done") && receipt && (
        <div className="receipt" role="status">
          <svg className={stage === "done" ? "ring ok" : "ring"} viewBox="0 0 96 96" aria-hidden="true">
            <circle cx="48" cy="48" r="42" />{stage === "done" && <path d={asks ? "M48 24v26l16 9" : "M29 50l13 13 26-29"} />}
          </svg>
          {stage === "saving" ? <p className="big">Recording payment…</p> : <>
            <p className="big">{asks ? `Waiting for ${to.name}` : "Payment recorded"}</p>
            <p className="sum">{formatMoney(receipt.payment.amount)}</p>
            <dl>
              <dt>From</dt><dd>{from.name}</dd>
              <dt>To</dt><dd>{to.name}</dd>
              <dt>Time</dt><dd>{receipt.time}</dd>
              <dt>Transaction no.</dt><dd>{receipt.payment.ref ?? "Not added"}</dd>
            </dl>
            <p className="hint">{asks ? `${to.name} will be asked to confirm. The balance changes after that.` : "Confirmed by you, not by the bank."}</p>
          </>}
        </div>
      )}
    </Dialog>
  );
}
