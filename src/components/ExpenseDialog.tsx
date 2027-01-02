import { useEffect, useRef, useState } from "react";
import { changeMode, readSplit, toExpense, withBill, type ExpenseDraft } from "../lib/draft";
import { CAN_SCAN } from "../lib/cloudConfig";
import { formatMoney, parseMoney } from "../lib/money";
import { offBy } from "../lib/receipt";
import { CATEGORIES, type Expense, type Member, type SplitMode } from "../lib/types";
import { Avatar, colourOf } from "./Avatar";
import type { Objection } from "../lib/objections";
import { BillEditor } from "./BillEditor";
import { CategoryIcon } from "./CategoryIcon";
import { Dialog } from "./Dialog";
import { ObjectionList } from "./Objections";

const MODES: Record<SplitMode, { label: string; unit: string }> = {
  equal: { label: "Equally", unit: "" },
  exact: { label: "Amounts", unit: "₹" },
  percent: { label: "Percent", unit: "%" },
  shares: { label: "Shares", unit: "×" },
  items: { label: "Items", unit: "" },
};

interface Props {
  draft: ExpenseDraft;
  members: Member[];
  objections: Objection[];
  onChange: (d: ExpenseDraft) => void;
  onSave: (e: Expense) => void;
  onDelete: (id: string) => void;
  onScan: () => void;
  onClose: () => void;
}

export function ExpenseDialog({ draft: d, members, objections, onChange, onSave, onDelete, onScan, onClose }: Props) {
  const [error, setError] = useState("");
  const set = (patch: Partial<ExpenseDraft>) => { setError(""); onChange({ ...d, ...patch }); };
  const result = readSplit(d, members);
  // Phones show the split as a second step. Wider screens show the whole form.
  const [step, setStep] = useState<1 | 2>(d.scanned ? 2 : 1);
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    box.current!.parentElement!.scrollTop = 0;
    box.current!.querySelector<HTMLElement>(step === 2 ? ".segments :checked" : ".summary")?.focus();
  }, [step]);
  const byItem = d.mode === "items";
  const setMode = (mode: SplitMode) => { setError(""); onChange(changeMode(d, mode, members)); };
  const people = members.filter((m) => d.on[m.id]).length;
  const everyone = members.every((m) => d.on[m.id]);

  /** Ticking people on or off re-splits evenly, so the numbers keep adding up. */
  const setPeople = (on: Record<string, boolean>) => { setError(""); onChange(changeMode({ ...d, on }, d.mode, members)); };

  const submit = () => {
    const r = toExpense(d, members);
    if (r.ok) onSave(r.expense);
    else {
      setError(r.error);
      setStep(d.title.trim() && (byItem || parseMoney(d.amount)) && d.date ? 2 : 1);
    }
  };

  return (
    <Dialog title={d.id ? "Edit expense" : "Add expense"} onClose={onClose} onSubmit={submit} footer={<>
      <p role="alert" className="error">{error}</p>
      {step === 2 && <button type="button" className="quiet phone" onClick={() => setStep(1)}>Back</button>}
      {d.id && <button type="button" className="quiet danger" onClick={() => onDelete(d.id!)}>Delete</button>}
      <button className="main">{d.id ? "Save changes" : "Add expense"}</button>
    </>}>
      <ObjectionList list={objections}><small>Fix it and save, or delete it. If it is right, talk to them: only they can remove the objection.</small></ObjectionList>
      <div className="steps" ref={box} data-step={step}>
      <div className="step one">
      <label className="amount">
        <span>Amount</span>
        <b aria-hidden="true">₹</b>
        <input id="amount" inputMode="decimal" autoComplete="off" placeholder="0" value={d.amount} readOnly={byItem}
          onChange={(e) => set({ amount: e.target.value })}
          onBlur={() => d.mode === "exact" && !result.ok && Object.values(d.values).every((v) => v === "0")
            && onChange(changeMode(d, "exact", members))} />
      </label>
      {byItem ? <p className="hint from">The amount is the total of your items.</p>
        : <button type="button" className="text from" onClick={() => { setMode("items"); setStep(2); }}>Have a bill? Split it by items</button>}
      {CAN_SCAN && !d.scanned && <button type="button" className="scan-button" onClick={onScan}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3.500l1.500-2.500h6L16.500 8H20v11H4zM12 16.500a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400" /></svg>Scan a bill</button>}
      <label>What was it for?
        <input id="title" autoComplete="off" maxLength={80} placeholder="Dinner, cab, tickets" value={d.title}
          onChange={(e) => set({ title: e.target.value })} />
      </label>
      <fieldset className="chips">
        <legend>Category</legend>
        {CATEGORIES.map((c) => (
          <label key={c}>
            <input type="radio" name="category" checked={d.category === c} onChange={() => set({ category: c })} />
            <span><CategoryIcon name={c} />{c}</span>
          </label>
        ))}
      </fieldset>
      <div className="pair">
        <label>Paid by
          <select id="paid-by" value={d.paidBy} onChange={(e) => set({ paidBy: e.target.value })}>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <label>Date
          <input id="date" type="date" value={d.date} onChange={(e) => set({ date: e.target.value })} />
        </label>
      </div>
      <button type="button" className="summary phone" onClick={() => setStep(2)}>
        <span><b>{d.mode === "equal" ? "Split equally" : `Split by ${MODES[d.mode].label.toLowerCase()}`}</b>
          <small>{byItem ? "Each person pays for what they had" : people === members.length ? `Everyone, ${people} people` : `${people} of ${members.length} people`}</small></span>
        <span>Change</span>
      </button>
      </div>
      <div className="step two">
      <fieldset className="segments" style={{ ["--at" as string]: Object.keys(MODES).indexOf(d.mode) }}>
        <legend>Split</legend>
        <i className="thumb" />
        {(Object.keys(MODES) as SplitMode[]).map((mode) => (
          <label key={mode}>
            <input type="radio" name="mode" checked={d.mode === mode}
              onChange={() => setMode(mode)} />
            <span>{MODES[mode].label}</span>
          </label>
        ))}
      </fieldset>
      {byItem && d.bill && d.scanned && (() => {
        const off = offBy(d.bill, d.scanned.total);
        return <p className={`scan-note ${off ? "off" : ""}`} role="status">
          <b>Read from your photo. Check every line.</b>
          {off === null ? "No total was found on the bill, so compare it yourself." : off === 0 ? `Adds up to the printed total, ${formatMoney(d.scanned.total)}.`
            : `The bill says ${formatMoney(d.scanned.total)}, but this adds up to ${formatMoney(Math.abs(off))} ${off > 0 ? "more" : "less"}.`}
        </p>;
      })()}
      {byItem && d.bill && <BillEditor bill={d.bill} members={members} onChange={(bill) => { setError(""); onChange(withBill(d, bill)); }} />}
      <div className="split">
        <div className="portions" aria-hidden="true">
          {members.map((m) => (
            <i key={m.id} style={{ flexGrow: result.ok ? (result.shares[m.id] ?? 0) / Object.values(result.shares).reduce((a, b) => a + b, 0) : 0, background: colourOf(members, m.id)[0] }} />
          ))}
        </div>
        <div className="split-head">
          <span className={!result.ok && d.amount ? "warn" : ""}>{result.ok ? (byItem ? `Total ${formatMoney(result.amount)}` : "Adds up") : byItem ? result.error : d.amount ? result.error : "Enter the amount to see each share"}</span>
          {!byItem && <button type="button" className="text" onClick={() => setPeople(Object.fromEntries(members.map((m) => [m.id, !everyone])))}>
            {everyone ? "Clear all" : "Select all"}
          </button>}
        </div>
        {members.map((m) => (
          <div key={m.id} className="person">
            <label>
              {!byItem && <input type="checkbox" checked={!!d.on[m.id]} onChange={(e) => setPeople({ ...d.on, [m.id]: e.target.checked })} />}
              <Avatar members={members} id={m.id} /><span>{m.name}</span>
            </label>
            {d.mode !== "equal" && !byItem && d.on[m.id] && (
              <span className="unit">
                <input id={`split-${m.id}`} aria-label={`${m.name}, ${MODES[d.mode].label.toLowerCase()}`} inputMode="decimal" autoComplete="off"
                  value={d.values[m.id] ?? ""} onChange={(e) => set({ values: { ...d.values, [m.id]: e.target.value } })} />
                {MODES[d.mode].unit}
              </span>
            )}
            {d.mode !== "exact" && <output>{result.ok && result.shares[m.id] ? formatMoney(result.shares[m.id]!) : "–"}</output>}
          </div>
        ))}
      </div>
      </div>
      </div>
    </Dialog>
  );
}
