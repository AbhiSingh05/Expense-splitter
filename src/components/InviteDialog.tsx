import { useEffect, useState } from "react";
import type { Cloud } from "../lib/useCloud";
import type { Group } from "../lib/types";
import { Dialog } from "./Dialog";

export function InviteDialog({ group, cloud, onClose }: { group: Group; cloud: Cloud; onClose: () => void }) {
  const about = cloud.info[group.id];
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [off, setOff] = useState(false);
  const make = () => {
    setError(""); setNote(""); setOff(false);
    cloud.makeInvite(group).then(
      (token) => setLink(`${location.origin}${location.pathname}#join-${token}`),
      () => setError("The link could not be made. Check your internet and try again."));
  };
  useEffect(make, []);

  const text = `Join "${group.name}" on Hisaab, so we can track our shared expenses: ${link}`;
  const send = async () => {
    if (!link) return make();
    if (matchMedia("(pointer: coarse)").matches && navigator.share) {
      try { await navigator.share({ text }); } catch { /* closed */ }
    } else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setNote("Link copied"); }
    catch { setError("Copying is blocked here. Select the link instead."); }
  };
  const stop = async () => {
    setError("");
    try { await cloud.stopInvite(group); setLink(""); setOff(true); setNote("Link turned off. Nobody new can join with it."); }
    catch { setError("The link could not be turned off. Check your internet and try again."); }
  };
  return (
    <Dialog title="Invite friends" onClose={onClose} onSubmit={() => void send()} footer={<>
      <p role="alert" className="error">{error}</p>
      {link && <button type="button" className="quiet" onClick={() => void copy()}>Copy link</button>}
      <button className="main" disabled={!link && !off && !error}>{link ? "Send link" : off || error ? "Make a link" : "Making a link…"}</button>
    </>}>
      <p className="big">Let friends into {group.name}</p>
      <p>They open the link, sign in with Google and say who they are. After that, everyone can see and add expenses.</p>
      {link && <input id="invite-link" aria-label="Invite link" readOnly value={link} onFocus={(e) => e.target.select()} />}
      <p className="hint good" role="status">{note}</p>
      <p className="hint">{(about?.size ?? 1) > 1 ? `${about!.size} people have joined so far. ` : ""}Anyone with the link can join, so send it only to this group.
        {link && <> <button type="button" className="text" onClick={() => void stop()}>Turn off this link</button></>}</p>
    </Dialog>
  );
}
