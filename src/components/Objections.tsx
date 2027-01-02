import type { ReactNode } from "react";
import type { Objection } from "../lib/objections";

const Flag = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4M6 5h11l-2.500 4L17 13H6" /></svg>;

/** Small red note on a row in the list. */
export const ObjectionTag = ({ list }: { list: Objection[] }) => (list.length ? (
  <span className="flag"><Flag />{list.length > 1 ? `${list.length} people say this is wrong` : list[0]!.mine ? "You said this is wrong" : `${list[0]!.by} says this is wrong`}</span>
) : null);

/** Everything people said about one expense. */
export const ObjectionList = ({ list, children }: { list: Objection[]; children?: ReactNode }) => (list.length ? (
  <section className="objections" aria-label="Objections">
    {list.map((o) => (
      <p key={o.by + o.reason}><Flag /><span><b>{o.mine ? "You" : o.by}</b>: {o.reason}{o.changed && <small>The expense was changed after this.</small>}</span></p>
    ))}
    {children}
  </section>
) : null);
