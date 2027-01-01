import { useState } from "react";
import { newId } from "../lib/draft";
import { parseMoney } from "../lib/money";
import type { Member, Payment } from "../lib/types";
import { Dialog } from "./Dialog";

export interface PaymentDraft { from: string; to: string; amount: string; date: string }

interface Props {
  draft: PaymentDraft;
  members: Member[];
  onChange: (d: PaymentDraft) => void;
  onSave: (p: Payment) => void;
  onClose: () => void;
}

export function PaymentDialog({ draft: d, members, onChange, onSave, onClose }: Props) {
  const [error, setError] = useState("");
  const set = (patch: Partial<PaymentDraft>) => { setError(""); onChange({ ...d, ...patch }); };
  const submit = () => {
    const amount = parseMoney(d.amount);
    if (!amount) return setError("Enter an amount above zero.");
    if (d.from === d.to) return setError("Choose two different people.");
    if (!d.date) return setError("Choose a date.");
    onSave({ ...d, id: newId(), amount });
  };
  const person = (id: "from" | "to", label: string) => (
    <label>{label}
      <select id={`pay-${id}`} value={d[id]} onChange={(e) => set({ [id]: e.target.value })}>
        {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
    </label>
  );
  return (
    <Dialog title="Record a payment" onClose={onClose} onSubmit={submit} footer={<>
      <p role="alert" className="error">{error}</p>
      <button className="main">Record payment</button>
    </>}>
      <label className="amount">
        <span>Amount</span>
        <b aria-hidden="true">₹</b>
        <input id="pay-amount" inputMode="decimal" autoComplete="off" placeholder="0" value={d.amount}
          onChange={(e) => set({ amount: e.target.value })} />
      </label>
      <div className="pair">{person("from", "Who paid")}{person("to", "Who received")}</div>
      <label>Date<input id="pay-date" type="date" value={d.date} onChange={(e) => set({ date: e.target.value })} /></label>
      <p className="hint">This only keeps a record. Send the money yourself by UPI, cash or bank transfer.</p>
    </Dialog>
  );
}
