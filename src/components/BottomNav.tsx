export const VIEWS = ["balances", "expenses", "settle"] as const;
export type View = (typeof VIEWS)[number];

const ICONS: Record<View | "add", string> = {
  balances: "M12 3v18M12 6h8v4h-8M12 14H5v4h7",
  expenses: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  settle: "M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4",
  add: "M12 5v14M5 12h14",
};
const Icon = ({ name }: { name: View | "add" }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>;

interface Props { view: View; due: number; flagged: number; onView: (v: View) => void; onAdd: () => void }

/** Phones only. Wider screens show all three views together. */
export function BottomNav({ view, due, flagged, onView, onAdd }: Props) {
  const tab = (name: View, label: string) => (
    <button aria-current={view === name ? "page" : undefined} onClick={() => onView(name)}>
      <span><Icon name={name} />{name === "settle" && due > 0 && <em aria-label={`${due} payments due`}>{due}</em>}{name === "expenses" && flagged > 0 && <em aria-label={`${flagged} of your expenses have an objection`}>{flagged}</em>}</span>{label}
    </button>
  );
  return (
    <nav className="bottom" aria-label="Views">
      {tab("balances", "Balances")}{tab("expenses", "Expenses")}
      <button className="add-tab" aria-label="Add expense" onClick={onAdd}><span><Icon name="add" /></span>Add</button>
      {tab("settle", "Settle")}
    </nav>
  );
}
