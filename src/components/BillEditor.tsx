import { useEffect, useRef } from "react";
import { blankItem, type BillDraft, type Extra, type ItemDraft } from "../lib/bill";
import type { Member } from "../lib/types";
import { Avatar } from "./Avatar";
import { Cross } from "./Dialog";

const EXTRAS = [["tax", "Tax"], ["tip", "Tip"], ["discount", "Discount"]] as const;

interface Props { bill: BillDraft; members: Member[]; onChange: (b: BillDraft) => void }

export function BillEditor({ bill, members, onChange }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const length = useRef(bill.items.length);
  useEffect(() => {
    if (bill.items.length > length.current) [...box.current!.querySelectorAll(".item")].at(-1)?.querySelector("input")?.focus();
    length.current = bill.items.length;
  }, [bill.items.length]);

  const setItem = (id: string, patch: Partial<ItemDraft>) =>
    onChange({ ...bill, items: bill.items.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  const setExtra = (key: (typeof EXTRAS)[number][0], patch: Partial<Extra>) => onChange({ ...bill, [key]: { ...bill[key], ...patch } });
  const add = () => onChange({ ...bill, items: [...bill.items, blankItem(members)] });
  const everyone = (x: ItemDraft) => members.every((m) => x.who.includes(m.id));

  /** From "everyone", the first tap picks just that person. After that, taps add or remove people. */
  const toggle = (x: ItemDraft, id: string) =>
    setItem(x.id, { who: everyone(x) ? [id] : x.who.includes(id) ? x.who.filter((w) => w !== id) : [...x.who, id] });

  return (
    <div className="bill" ref={box}>
      <p className="hint">Add each item, then tap who had it.</p>
      {bill.items.map((x, i) => {
        const label = x.name.trim() || `item ${i + 1}`;
        return (
          <div key={x.id} className="item" role="group" aria-label={label}>
            <div className="item-line">
              <input id={`name-${x.id}`} aria-label={`Name of item ${i + 1}`} autoComplete="off" maxLength={60} placeholder={i ? "Item" : "Paneer tikka"} value={x.name}
                onChange={(e) => setItem(x.id, { name: e.target.value })} />
              <span className="unit">₹<input id={`price-${x.id}`} aria-label={`Price of ${label}`} inputMode="decimal" autoComplete="off" placeholder="0" value={x.amount}
                onChange={(e) => setItem(x.id, { amount: e.target.value })}
                onKeyDown={(e) => { if (e.key === "Enter" && i === bill.items.length - 1) { e.preventDefault(); add(); } }} /></span>
              <button type="button" className="icon" aria-label={`Remove ${label}`} disabled={bill.items.length === 1}
                onClick={() => onChange({ ...bill, items: bill.items.filter((y) => y.id !== x.id) })}><Cross /></button>
            </div>
            <div className="who">
              <button type="button" aria-pressed={everyone(x)} onClick={() => setItem(x.id, { who: members.map((m) => m.id) })}>Everyone</button>
              {members.map((m) => (
                <button key={m.id} type="button" aria-pressed={!everyone(x) && x.who.includes(m.id)} onClick={() => toggle(x, m.id)}>
                  <Avatar members={members} id={m.id} /><span>{m.name}</span></button>
              ))}
            </div>
          </div>
        );
      })}
      <button type="button" className="quiet" disabled={bill.items.length >= 60} onClick={add}>Add an item</button>
      <div className="extras">
        {EXTRAS.map(([key, label]) => (
          <div key={key}>
            <label htmlFor={`extra-${key}`}>{label}</label>
            <span>
              <input id={`extra-${key}`} inputMode="decimal" autoComplete="off" placeholder="0" value={bill[key].value} onChange={(e) => setExtra(key, { value: e.target.value })} />
              <button type="button" aria-label={`${label} is in ${bill[key].percent ? "percent" : "rupees"}. Change`} onClick={() => setExtra(key, { percent: !bill[key].percent })}>{bill[key].percent ? "%" : "₹"}</button>
            </span>
          </div>
        ))}
      </div>
      <p className="hint">Tap ₹ to switch to percent. Tax, tip and discount are shared in proportion to what each person had.</p>
    </div>
  );
}
