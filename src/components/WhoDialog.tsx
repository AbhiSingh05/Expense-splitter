import { useState } from "react";
import { newId } from "../lib/draft";
import { firstName, type Cloud } from "../lib/useCloud";
import type { Group } from "../lib/types";
import { Avatar } from "./Avatar";
import { Dialog } from "./Dialog";

/** After joining: which name in the group is you? */
export function WhoDialog({ group, cloud, onDone }: { group: Group; cloud: Cloud; onDone: () => void }) {
  const taken = cloud.info[group.id]?.taken ?? [];
  const free = group.members.filter((m) => !taken.includes(m.id));
  const [pick, setPick] = useState<string | null>(null);
  const [name, setName] = useState(cloud.person ? firstName(cloud.person) : "");
  const [error, setError] = useState("");
  const submit = () => {
    if (!pick) return setError("Choose your name first.");
    const own = name.trim();
    if (pick === "new") {
      if (!own) return setError("Type your name.");
      if (group.members.some((m) => m.name.toLowerCase() === own.toLowerCase())) return setError("That name is already in the group. Choose it above, or add an initial.");
    }
    const member = pick === "new" ? { id: newId(), name: own } : group.members.find((m) => m.id === pick)!;
    void cloud.claim(group.id, member, pick === "new", group.members.length);
    onDone();
  };
  return (
    <Dialog title={group.name} onClose={onDone} onSubmit={submit} footer={<>
      <p role="alert" className="error">{error}</p>
      <button className="main">That's me</button>
    </>}>
      <p className="big">Which one is you?</p>
      <fieldset className="who-list">
        <legend className="sr">Your name in this group</legend>
        {free.map((m) => (
          <label key={m.id}><input type="radio" name="who" checked={pick === m.id} onChange={() => { setError(""); setPick(m.id); }} />
            <Avatar members={group.members} id={m.id} /><span>{m.name}</span></label>
        ))}
        <label><input type="radio" name="who" checked={pick === "new"} onChange={() => { setError(""); setPick("new"); }} /><span>I am not in this list</span></label>
      </fieldset>
      {pick === "new" && <label>Your name<input id="my-name" maxLength={24} autoComplete="off" value={name} onChange={(e) => { setError(""); setName(e.target.value); }} /></label>}
    </Dialog>
  );
}
