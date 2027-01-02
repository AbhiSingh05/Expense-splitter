import { useState } from "react";
import { newId } from "../lib/draft";
import { isUsed } from "../lib/ledger";
import { isUpiId } from "../lib/upi";
import type { Group, Member } from "../lib/types";
import { Cross, Dialog } from "./Dialog";

export interface GroupDraft { id: string | null; name: string; me: string; members: Member[] }

const DEFAULT_NAME = /^Person \d+$/;

/** "Person 4" for a fourth person, or the next number that is free. */
export function defaultName(members: Member[]): string {
  let n = members.length + 1;
  while (members.some((m) => m.name.trim().toLowerCase() === `person ${n}`)) n++;
  return `Person ${n}`;
}

export function blankGroup(): GroupDraft {
  const me = newId();
  return { id: null, name: "", me, members: [{ id: me, name: "You" }, { id: newId(), name: "Person 2" }, { id: newId(), name: "Person 3" }] };
}

interface Props {
  draft: GroupDraft;
  group: Group | undefined;
  /** People who joined with their own account. */
  taken: string[];
  /** Set when others share the group: what the delete button will do. */
  ending: "delete" | "leave" | null;
  onChange: (d: GroupDraft) => void;
  onSave: (d: GroupDraft) => void;
  onDelete: () => void;
  onClose: () => void;
}

export function GroupDialog({ draft: d, group, taken, ending, onChange, onSave, onDelete, onClose }: Props) {
  const [error, setError] = useState("");
  const [sure, setSure] = useState(false);
  const set = (patch: Partial<GroupDraft>) => { setError(""); onChange({ ...d, ...patch }); };
  const [showUpi, setShowUpi] = useState(() => d.members.some((m) => m.upi));
  const rename = (id: string, patch: Partial<Member>) => set({ members: d.members.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  const locked = (id: string) => id === d.me || taken.includes(id) || (!!group && isUsed(group, id));

  const submit = () => {
    const members = d.members.map((m) => ({ ...m, name: m.name.trim(), upi: m.upi?.trim() || undefined })).filter((m) => m.name || locked(m.id));
    const names = members.map((m) => m.name.toLowerCase());
    if (!d.name.trim()) return setError("Give the group a name.");
    if (names.includes("")) return setError("This person has records, so they need a name.");
    if (members.length < 2) return setError("Add at least two people.");
    if (new Set(names).size < names.length) return setError("Two people have the same name. Add an initial to tell them apart.");
    const wrong = members.find((m) => m.upi && !isUpiId(m.upi));
    if (wrong) return setError(`Check the UPI ID of ${wrong.name}. It looks like name@bank.`);
    onSave({ ...d, name: d.name.trim(), members });
  };

  return (
    <Dialog title={d.id ? "Edit group" : "New group"} onClose={onClose} onSubmit={submit} footer={<>
      <p role="alert" className="error">{error}</p>
      {d.id && <button type="button" className="quiet danger" onClick={() => (ending && !sure ? setSure(true) : onDelete())}>
        {!ending ? "Delete group" : ending === "leave" ? (sure ? "Yes, leave it" : "Leave group") : sure ? "Yes, delete for everyone" : "Delete for everyone"}</button>}
      <button className="main">{d.id ? "Save changes" : "Create group"}</button>
    </>}>
      <label>Group name
        <input id="group-name" autoComplete="off" maxLength={40} placeholder="Manali trip, Flat 302" value={d.name}
          onChange={(e) => set({ name: e.target.value })} />
      </label>
      <fieldset className="members">
        <legend>People</legend>
        <p className="hint">Click a name to change it.{taken.length > 0 && " People who joined with their own account look after their own name and UPI ID."}</p>
        {d.members.map((m, i) => (
          <div key={m.id}>
            <input id={`member-${m.id}`} aria-label={`Person ${i + 1} name`} autoComplete="off" maxLength={24} placeholder="Name" value={m.name} disabled={taken.includes(m.id)}
              onFocus={(e) => DEFAULT_NAME.test(m.name) && e.target.select()}
              onChange={(e) => rename(m.id, { name: e.target.value })} />
            <label><input type="radio" name="me" disabled={taken.includes(m.id)} checked={d.me === m.id} onChange={() => set({ me: m.id })} /> Me</label>
            <button type="button" className="icon" disabled={locked(m.id)} aria-label={`Remove ${m.name || `person ${i + 1}`}`}
              title={locked(m.id) ? "People with records, and you, cannot be removed" : "Remove"}
              onClick={() => set({ members: d.members.filter((x) => x.id !== m.id) })}><Cross /></button>
            {showUpi && <input id={`upi-${m.id}`} className="upi-field" aria-label={`UPI ID of ${m.name || `person ${i + 1}`}`} placeholder="UPI ID, such as name@bank"
              inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={taken.includes(m.id)} value={m.upi ?? ""} onChange={(e) => rename(m.id, { upi: e.target.value })} />}
          </div>
        ))}
        <button type="button" className="quiet" disabled={d.members.length >= 30}
          onClick={() => set({ members: [...d.members, { id: newId(), name: defaultName(d.members) }] })}>Add a person</button>
        {!showUpi && <button type="button" className="text" onClick={() => setShowUpi(true)}>Add UPI IDs for payments</button>}
      </fieldset>
    </Dialog>
  );
}
