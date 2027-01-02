import { useMemo, useState } from "react";
import { today } from "../lib/draft";
import { formatMoney } from "../lib/money";
import { useSeen } from "../lib/motion";
import { CATEGORIES, type Group } from "../lib/types";
import { CategoryIcon } from "./CategoryIcon";

interface Props { group: Group; query: string; dayLabel: (iso: string) => string; onPick: (query: string) => void }

const R = 76, ROUND = 2 * Math.PI * R;
const MAX_DAYS = 14;

/** Every calendar day from the first to the last expense, at most the latest 14. */
function daysOf(group: Group): { date: string; sum: number }[] {
  const sums = new Map<string, number>();
  for (const e of group.expenses) sums.set(e.date, (sums.get(e.date) ?? 0) + e.amount);
  const dates = [...sums.keys()].sort();
  const first = dates[0], last = dates.at(-1);
  if (!first || !last) return [];
  const [y, m, d] = last.split("-").map(Number);
  const days = [];
  for (let back = 0; back < MAX_DAYS; back++) {
    const date = today(new Date(y!, m! - 1, d! - back));
    if (date < first) break;
    days.unshift({ date, sum: sums.get(date) ?? 0 });
  }
  return days;
}

/** Where the money went. Tapping a category or a day filters the expense list. */
export function Spending({ group, query, dayLabel, onPick }: Props) {
  const box = useSeen<HTMLElement>();
  const [hover, setHover] = useState<string | null>(null);
  const { total, parts, days } = useMemo(() => {
    const total = group.expenses.reduce((sum, e) => sum + e.amount, 0);
    let at = 0;
    const parts = CATEGORIES.map((c) => {
      const sum = group.expenses.reduce((s, e) => s + (e.category === c ? e.amount : 0), 0);
      const part = { c, sum, start: at / total, share: sum / total };
      at += sum;
      return part;
    }).filter((p) => p.sum > 0);
    return { total, parts, days: daysOf(group) };
  }, [group]);
  const most = Math.max(...days.map((d) => d.sum));
  const picked = parts.find((p) => p.c === query)?.c ?? null;
  const focus = parts.find((p) => p.c === (hover ?? picked));
  const pick = (q: string) => onPick(q === query ? "" : q);
  const gap = parts.length > 1 ? 3 : 0;

  return (
    <section className="spending" ref={box}>
      <h2>Where it went</h2>
      <div className="donut" key={group.id}>
        <div className="ring-box">
          <svg viewBox="0 0 200 200" aria-hidden="true">
            {parts.map((p, i) => (
              <circle key={p.c} className={`arc c-${p.c} ${focus && focus.c !== p.c ? "dim" : ""}`} cx="100" cy="100" r={R}
                strokeDasharray={`${Math.max(1, p.share * ROUND - gap)} ${ROUND}`} transform={`rotate(${p.start * 360 - 90} 100 100)`}
                style={{ ["--len" as string]: p.share * ROUND, transitionDelay: `${i * 90}ms` }}
                onPointerEnter={() => setHover(p.c)} onPointerLeave={() => setHover(null)} onClick={() => pick(p.c)} />
            ))}
          </svg>
          <p><b>{formatMoney(focus?.sum ?? total)}</b><span>{focus ? `${focus.c}, ${Math.round(focus.share * 100) || "under 1"}%` : "in total"}</span></p>
        </div>
        <ul>
          {[...parts].sort((a, b) => b.sum - a.sum).map((p) => (
            <li key={p.c}>
              <button aria-pressed={picked === p.c} onClick={() => pick(p.c)} onPointerEnter={() => setHover(p.c)} onPointerLeave={() => setHover(null)}>
                <CategoryIcon name={p.c} /><span>{p.c}</span><b>{formatMoney(p.sum)}</b>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {days.length > 1 && (
        <div className="days" key={`${group.id}-days`}>
          <h3>Day by day</h3>
          <ul>
            {days.map((d, i) => {
              const label = dayLabel(d.date);
              return (
                <li key={d.date}>
                  <button disabled={!d.sum} aria-pressed={query === label} aria-label={`${label}: ${formatMoney(d.sum)}`} onClick={() => pick(label)}>
                    <output aria-hidden="true">{formatMoney(Math.round(d.sum / 100) * 100)}</output>
                    <i className={d.sum === most ? "top" : ""} style={{ height: `${(d.sum / most) * 100}%`, transitionDelay: `${i * 50}ms` }} />
                    <small aria-hidden="true">{Number(d.date.slice(8))}</small>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
