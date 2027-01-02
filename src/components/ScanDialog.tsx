import { useEffect, useRef, useState } from "react";
import type { ExpenseDraft } from "../lib/draft";
import { draftFromReceipt } from "../lib/receipt";
import type { Member } from "../lib/types";
import { Dialog } from "./Dialog";

interface Props { draft: ExpenseDraft; members: Member[]; onDone: (d: ExpenseDraft) => void; onClose: () => void }

/** Photo of a bill in, filled-in form out. Nothing is saved until the person has checked the form. */
export function ScanDialog({ draft, members, onDone, onClose }: Props) {
  const [picture, setPicture] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const open = useRef(true);
  const last = useRef<Blob | null>(null);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);
  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture); }, [picture]);

  const read = async (file: Blob | null | undefined) => {
    if (!file) return;
    last.current = file;
    setPicture(URL.createObjectURL(file));
    setError("");
    setBusy(true);
    const result = await import("../lib/scan").then((m) => m.readReceipt(file), () => ({ ok: false as const, error: "Reading a bill needs the internet. You can type the items instead." }));
    if (!open.current) return;
    setBusy(false);
    if (!result.ok) return setError(result.error);
    const filled = draftFromReceipt(result.receipt, draft, members);
    if (filled) onDone(filled);
    else setError("No items were found. Lay the bill flat, in good light, and keep all of it in the picture.");
  };
  const sample = async () => {
    try { await read(await (await fetch("./sample-bill.jpg")).blob()); } catch { setError("The sample bill could not be loaded."); }
  };
  const picker = (id: string, label: string, camera: boolean) => (
    <label className={`shoot ${camera ? "camera" : ""}`}>{label}
      <input id={id} type="file" accept="image/*" {...(camera && { capture: "environment" as const })} onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} /></label>
  );
  return (
    <Dialog title="Scan a bill" onClose={onClose} onSubmit={() => void (error && read(last.current))} footer={<>
      <p role="alert" className="error">{error}</p>
      {error && last.current && <button className="main">Try again</button>}
    </>}>
      {picture && (
        <div className={busy ? "scanning busy" : "scanning"}><img src={picture} alt="Your bill" />{busy && <i />}</div>
      )}
      {busy ? <p className="big" role="status">Reading the items…</p> : <>
        {!picture && <p className="big">Take a photo, and the items fill in by themselves</p>}
        <div className="shoots">{picker("bill-camera", "Take a photo", true)}{picker("bill-file", "Choose a picture", false)}
          {!picture && <button type="button" className="text" onClick={() => void sample()}>No bill with you? Try a sample</button>}</div>
      </>}
      <p className="hint">The picture goes to Google's Gemini AI to be read. Google may keep it and have people review it, so cover card numbers, phone numbers and names first. Hisaab does not store it.</p>
      <p className="hint tiny">Protected by reCAPTCHA. Google's <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Privacy Policy</a> and <a href="https://policies.google.com/terms" target="_blank" rel="noreferrer">Terms</a> apply.</p>
    </Dialog>
  );
}
