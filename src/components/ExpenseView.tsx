import { billShares } from "../lib/bill";
import { sharesOf } from "../lib/ledger";
import { formatMoney } from "../lib/money";
import type { Expense, Group } from "../lib/types";
import { Avatar } from "./Avatar";
import { CategoryIcon } from "./CategoryIcon";
import { Dialog } from "./Dialog";

interface Props { expense: Expense; group: Group; author: string; day: string; onClose: () => void }

/** An expense that someone else added: everything to check, nothing to change. */
export function ExpenseView({ expense: e, group, author, day, onClose }: Props) {
  const shares = sharesOf(e);
  const name = (id: string) => group.members.find((m) => m.id === id)?.name ?? "?";
  const extras = e.bill ? ([["Tax", e.bill.tax], ["Tip", e.bill.tip], ["Discount", -e.bill.discount]] as const).filter(([, v]) => v) : [];
  return (
    <Dialog title="Expense" onClose={onClose} onSubmit={onClose} footer={<button className="main">Done</button>}>
      <div className="view-top"><CategoryIcon name={e.category} /><p><b>{formatMoney(e.amount)}</b><span>{e.title}</span></p></div>
      <p className="lock"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3" /></svg>
        <span>Added by <b>{author}</b>. Only they can change or delete it.</span></p>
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
    </Dialog>
  );
}
