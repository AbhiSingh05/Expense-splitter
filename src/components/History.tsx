import { useState } from "react";
import { verbOf, type Line } from "../lib/history";
import type { Group } from "../lib/types";
import { Avatar } from "./Avatar";
import { Dialog } from "./Dialog";

const time = (at: number) => new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const day = (at: number) => new Date(at).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const PAGE = 40;

/** The lines themselves, used for a whole group and for a single expense. */
export function HistoryList({ events, group, since = Infinity }: { events: Line[]; group: Group; since?: number }) {
  const [shown, setShown] = useState(PAGE);
  let last = "";
  return (
    <ol className="history">
      {events.slice(0, shown).map((e) => {
        const date = day(e.at), first = date !== last;
        last = date;
        const who = group.members.find((m) => m.name === e.by);
        return (
          <li key={e.key} className={`k-${e.kind} ${!e.mine && e.at > since ? "new" : ""}`}>
            {first && <h3>{date}</h3>}
            {who ? <Avatar members={group.members} id={who.id} /> : <span className="avatar" aria-hidden="true">?</span>}
            <div>
              <p><b>{e.mine ? "You" : e.by}</b> {verbOf(e)}{e.about && <> <b>{e.about}</b></>}</p>
              {e.was?.map(([label, before, after], i) => <p key={i} className="was">{label}: {before && <><del>{before}</del> <span aria-label="to">→</span> </>}<ins>{after}</ins></p>)}
              <small>{time(e.at)}</small>
            </div>
          </li>
        );
      })}
      {events.length > shown && <li className="more"><button type="button" className="quiet" onClick={() => setShown(shown + PAGE)}>Show older</button></li>}
    </ol>
  );
}

export function HistoryDialog({ events, group, since, onClose }: { events: Line[]; group: Group; since: number; onClose: () => void }) {
  const people = [...new Set(events.map((e) => e.by))];
  const [who, setWho] = useState<string | null>(null);
  return (
    <Dialog title={`History of ${group.name}`} onClose={onClose} onSubmit={onClose} footer={<button className="main">Done</button>}>
      {people.length > 1 && <div className="quick">
        <button type="button" aria-pressed={!who} onClick={() => setWho(null)}>Everyone</button>
        {people.map((p) => <button key={p} type="button" aria-pressed={who === p} onClick={() => setWho(p)}>{p}</button>)}
      </div>}
      {events.length ? <HistoryList key={who} events={who ? events.filter((e) => e.by === who) : events} group={group} since={since} />
        : <p className="calm">Nothing here yet. Changes to expenses, payments and people will show up with a name and time.</p>}
      <p className="hint">Nobody can edit or delete history, not even their own.</p>
    </Dialog>
  );
}
