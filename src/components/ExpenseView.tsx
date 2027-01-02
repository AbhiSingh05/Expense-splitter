import { useState } from "react";
import { billShares } from "../lib/bill";
import { sharesOf } from "../lib/ledger";
import { formatMoney } from "../lib/money";
import type { Line } from "../lib/history";
import { MAX_REASON, REASONS, type Objection } from "../lib/objections";
import type { Expense, Group } from "../lib/types";
import { Avatar } from "./Avatar";
import { CategoryIcon } from "./CategoryIcon";
import { Dialog } from "./Dialog";
import { HistoryList } from "./History";
import { ObjectionList } from "./Objections";

interface Props {
  expense: Expense; group: Group; author: string; day: string; objections: Objection[]; history: Line[];
  onObject: (reason: string) => void; onWithdraw: () => void; onClose: () => void;
}

/** An expense that someone else added: everything to check, nothing to change. */
export function ExpenseView({ expense: e, group, author, day, objections, history, onObject, onWithdraw, onClose }: Props) {
  const [writing, setWriting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const mine = objections.find((o) => o.mine);
  const send = () => {
    if (!reason.trim()) return setError("Say what is wrong, so it can be fixed.");
    onObject(reason);
    setWriting(false);
    setReason("");
  };
  const shares = sharesOf(e);
  const name = (id: string) => group.members.find((m) => m.id === id)?.name ?? "?";
  const extras = e.bill ? ([["Tax", e.bill.tax], ["Tip", e.bill.tip], ["Discount", -e.bill.discount]] as const).filter(([, v]) => v) : [];
  return (
    <Dialog title="Expense" onClose={onClose} onSubmit={writing ? send : onClose} footer={<>
      <p role="alert" className="error">{error}</p>
      {writing ? <><button type="button" className="quiet" onClick={() => { setWriting(false); setError(""); }}>Back</button><button className="main">Send objection</button></>
        : <>{!mine && <button type="button" className="quiet danger" onClick={() => setWriting(true)}>This is wrong</button>}<button className="main">Done</button></>}
    </>}>
      {writing ? (
        <div className="objecting">
          <p className="big">What is wrong with “{e.title}”?</p>
          <div className="quick">{REASONS.map((r) => <button key={r} type="button" aria-pressed={reason === r} onClick={() => { setError(""); setReason(r); }}>{r}</button>)}</div>
          <label>Your reason<textarea id="reason" rows={3} maxLength={MAX_REASON} value={reason} placeholder="I left on Friday, before this dinner" onChange={(x) => { setError(""); setReason(x.target.value); }} /></label>
          <p className="hint">Everyone in the group will see it with your name. The balances stay the same until {author} changes or deletes the expense.</p>
        </div>
      ) : <>
      <div className="view-top"><CategoryIcon name={e.category} /><p><b>{formatMoney(e.amount)}</b><span>{e.title}</span></p></div>
      <p className="lock"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3" /></svg>
        <span>Added by <b>{author}</b>. Only they can change or delete it.</span></p>
      <ObjectionList list={objections}>{mine && <button type="button" onClick={onWithdraw}>{mine.changed ? "It is right now, remove my objection" : "Remove my objection"}</button>}</ObjectionList>
      <dl className="view-facts">
        <dt>Paid by</dt><dd>{name(e.paidBy)}</dd>
        <dt>Date</dt><dd>{day}</dd>
      </dl>
      {e.bill && (
        <dl className="view-facts">
          {e.bill.items.map((x, i) => <div key={i}><dt>{x.name}<small>{x.who.length === group.members.length ? "Everyone" : x.who.map(name).join(", ")}</small></dt><dd>{formatMoney(x.amount)}</dd></div>)}
          {extras.map(([label, v]) => <div key={label}><dt>{label}</dt><dd>{v < 0 ? "−" : ""}{formatMoney(Math.abs(v))}</dd></div>)}
          <div><dt>Total</dt><dd>{formatMoney(billShares(e.bill).amount)}</dd></div>
        </dl>
      )}
      <ul className="view-shares">
        {group.members.filter((m) => shares[m.id]).map((m) => (
          <li key={m.id}><Avatar members={group.members} id={m.id} /><span>{m.name}{m.id === group.me && m.name !== "You" ? " (you)" : ""}</span><b>{formatMoney(shares[m.id]!)}</b></li>
        ))}
      </ul>
      {history.length > 0 && <section className="view-history"><h3>What happened to it</h3><HistoryList events={history} group={group} /></section>}
      </>}
    </Dialog>
  );
}
