import { useState } from "react";
import { newId } from "../lib/draft";
import { backupName, isUntouched, makeBackup, mergeBackup, readBackupFile, replaceWith, saveFile, type Backup } from "../lib/backup";
import type { Group, State } from "../lib/types";
import { Dialog } from "./Dialog";

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const describe = (groups: Group[]) => `${count(groups.length, "group")}, ${count(groups.reduce((n, g) => n + g.expenses.length, 0), "expense")}`;
const when = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
};

interface Props { state: State; synced: boolean; status: string; /** The last backup has everything that is here now. */ upToDate: boolean; onSaved: () => void; onRestore: (next: State, text: string) => void; onClose: () => void }

export function BackupDialog({ state, synced, status, upToDate, onSaved, onRestore, onClose }: Props) {
  const [backup, setBackup] = useState<Backup | null>(null);
  const [how, setHow] = useState<"add" | "replace">(!synced && isUntouched(state) ? "replace" : "add");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  // Backing up comes first, and restoring after it. With nothing of their own here, people came to restore.
  const [asked, setAsked] = useState(false);
  const empty = !state.groups.length || (!synced && isUntouched(state));
  const canRestore = upToDate || empty || asked;

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError(""); setNote("");
    const result = await readBackupFile(file);
    setBackup(result.ok ? result.backup : null);
    if (!result.ok) setError(result.error);
  };
  const download = () => {
    setError("");
    saveFile(backupName(), makeBackup(state));
    setNote("Backup saved. Look for it in your downloads, then keep a copy in Drive, email or another device.");
    onSaved();
  };
  const restore = () => {
    if (how === "replace") return onRestore(replaceWith(backup!), "Backup restored");
    const { state: next, added } = mergeBackup(state, backup!);
    if (!added) return setError("Everything in this backup is already here.");
    // In an account every group needs an id that nobody else's group can have.
    const fresh = new Map(next.groups.filter((g) => !state.groups.includes(g)).map((g) => [g.id, newId()]));
    if (synced) next.groups = next.groups.map((g) => ({ ...g, id: fresh.get(g.id) ?? g.id }));
    if (synced) next.active = fresh.get(next.active) ?? next.active;
    onRestore(next, `${count(added, "group")} added from backup`);
  };

  return (
    <Dialog title="Backup" onClose={onClose} onSubmit={backup ? restore : upToDate ? onClose : download} footer={<>
      <p role="alert" className="error">{error}</p>
      {backup && <button type="button" className="quiet" onClick={() => { setBackup(null); setError(""); }}>Cancel</button>}
      {!backup && upToDate && <button type="button" className="quiet" onClick={download}>Download again</button>}
      <button className="main" disabled={!backup && !state.groups.length}>
        {backup ? (how === "replace" ? "Replace with backup" : "Add groups") : upToDate ? "Done" : "Download backup"}</button>
    </>}>
      {backup ? (
        <>
          <div className="found">
            <b>{describe(backup.groups)}</b>
            {when(backup.savedAt) && <small>Saved {when(backup.savedAt)}</small>}
            <ul>{backup.groups.map((g) => <li key={g.id}>{g.name}</li>)}</ul>
          </div>
          <fieldset className="choices">
            <legend>How should it be restored?</legend>
            <label><input type="radio" name="how" checked={how === "add"} onChange={() => { setError(""); setHow("add"); }} />
              <span><b>Add to what is here</b><small>Your groups stay as they are. If a group differs, the backup comes in as a copy.</small></span></label>
            {!synced && <label><input type="radio" name="how" checked={how === "replace"} onChange={() => { setError(""); setHow("replace"); }} />
              <span><b>Replace everything</b><small>{state.groups.length ? `Removes the ${describe(state.groups)} now in this browser.` : "There is nothing here to lose."}</small></span></label>}
          </fieldset>
        </>
      ) : (
        <>
          <div className="found">
            <b>{state.groups.length ? describe(state.groups) : "Nothing to back up yet"}</b>
            {state.groups.length > 0 && <small>{status}</small>}
          </div>
          <p className="hint">The file has names, expenses and UPI IDs that anyone who opens it can read, so share it with care.</p>
          <p className="hint good" role="status">{note}</p>
          {!canRestore && <button type="button" className="text have-file" onClick={() => setAsked(true)}>I already have a backup file</button>}
          {canRestore && <label className="pick">Restore from a backup file
            <input id="backup-file" type="file" accept=".json,application/json" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
            <span className="hint">Choose the .json file to bring its groups back. You will see what is in it first.</span>
          </label>}
        </>
      )}
    </Dialog>
  );
}
