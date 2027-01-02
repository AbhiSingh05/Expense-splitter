import { useEffect, useState } from "react";
import type { Cloud } from "../lib/useCloud";
import { Dialog } from "./Dialog";

const GoogleLogo = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.400 13.700 17.700 9.500 24 9.500z" />
    <path fill="#4285F4" d="M47 24.500c0-1.600-.2-3.100-.4-4.500H24v9h12.900c-.6 3-2.300 5.500-4.800 7.200l7.700 6C44.400 38 47 31.800 47 24.500z" />
    <path fill="#FBBC05" d="M10.500 28.600c-.5-1.500-.8-3-.8-4.600s.3-3.100.8-4.600l-8-6.200C.9 16.500 0 20.100 0 24s.9 7.500 2.600 10.800l7.900-6.200z" />
    <path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.400-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-7.900 6.200C6.500 42.600 14.600 48 24 48z" />
  </svg>
);

export const SYNC = { synced: "All changes saved", saving: "Syncing…", offline: "Offline. Changes will be sent later." };

export function AccountDialog({ cloud, onClose }: { cloud: Cloud; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { person, ready, trouble } = cloud;
  useEffect(() => { if (!cloud.ready) void cloud.prepare(); }, []);

  const signIn = async () => {
    if (trouble) return cloud.prepare();
    if (busy || !ready) return;
    setBusy(true);
    setError("");
    const problem = await cloud.signIn();
    setBusy(false);
    if (problem) setError(problem);
  };
  const signOut = async () => {
    setBusy(true);
    const left = await cloud.signOut();
    setBusy(false);
    if (left) onClose();
    else setError("Some changes have not been sent yet. Connect to the internet, wait a moment, then sign out.");
  };

  if (person) return (
    <Dialog title="Your account" onClose={onClose} onSubmit={onClose} footer={<>
      <p role="alert" className="error">{error}</p>
      <button type="button" className="quiet danger" disabled={busy} onClick={() => void signOut()}>{busy ? "Signing out…" : "Sign out"}</button>
      <button className="main">Done</button>
    </>}>
      <div className="account">
        {person.photo ? <img src={person.photo} alt="" width="64" height="64" referrerPolicy="no-referrer" /> : <span className="letter">{person.name[0]!.toUpperCase()}</span>}
        <p><b>{person.name}</b><span>{person.email}</span></p>
      </div>
      <p className={`sync ${cloud.sync}`} role="status">{SYNC[cloud.sync]}</p>
      <p className="hint">Your groups open on any phone or computer where you sign in. Signing out removes them from this screen, not from your account.</p>
    </Dialog>
  );
  return (
    <Dialog title={cloud.invite ? "Join a shared group" : "Sign in"} onClose={onClose} onSubmit={() => void signIn()} footer={<p role="alert" className="error">{error || trouble}</p>}>
      <p className="big">{cloud.invite ? "Sign in to join your friends" : "Same account book on every phone"}</p>
      <ul className="gains">
        <li>Your groups open on all your devices</li>
        <li>Friends add expenses from their own phones</li>
        <li>It still works offline and catches up later</li>
      </ul>
      <button className="google" disabled={(!ready && !trouble) || busy}><GoogleLogo />{busy ? "Waiting for Google…" : trouble ? "Try again" : ready ? "Continue with Google" : "Loading…"}</button>
      <p className="hint">Groups in this browser move to your account. Hisaab gets your name, email and photo from Google, nothing else. People in a group can see everything in it, UPI IDs included.</p>
    </Dialog>
  );
}
