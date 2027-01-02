import { useEffect, useRef, useState } from "react";
import { isSample } from "./backup";
import type { Change } from "./changes";
import type { Info, Person, Sync } from "./cloud";
import { CONFIG } from "./cloudConfig";
import { newId } from "./draft";
import { KEY, parseState } from "./store";
import type { Expense, Group, Payment } from "./types";

const SIGNED_IN = "hisaab.account";
const MOVING = "hisaab.moving";
const INVITE = "hisaab.invite";

const get = (store: () => Storage, key: string) => { try { return store().getItem(key); } catch { return null; } };
const put = (store: () => Storage, key: string, value: string | null) => {
  try { if (value === null) store().removeItem(key); else store().setItem(key, value); } catch { /* storage is blocked */ }
};
const local = () => localStorage, session = () => sessionStorage;

export const firstName = (who: Person) => (who.name.includes("@") ? who.name.split("@")[0]! : who.name.trim().split(/\s+/)[0]!).slice(0, 24) || "Me";

export const wasSignedIn = () => !!CONFIG && get(local, SIGNED_IN) === "1";

/** An invite link ends in #join-<token>. It is kept for this tab, so it survives signing in. */
function takeInvite(): string | null {
  const token = /^#join-([0-9a-f]{40})$/.exec(location.hash)?.[1];
  if (token) {
    put(session, INVITE, token);
    history.replaceState(null, "", location.pathname + location.search);
  }
  return CONFIG ? token ?? get(session, INVITE) : null;
}

/** local: this browser only. opening: signed in, groups on their way. cloud: synced. */
export type Mode = "local" | "opening" | "cloud";

interface Handlers {
  onGroups: (groups: Group[]) => void;
  /** Sign-in started or ended, so the screen should show other data. */
  onSwitch: (signedIn: boolean) => void;
  onJoined: (groupId: string) => void;
  onMessage: (text: string) => void;
}

/** Firebase is large, so it loads only for people who sign in. */
const loadCloud = () => import("./cloud");

export function useCloud(handlers: Handlers) {
  const [mode, setMode] = useState<Mode>(() => (wasSignedIn() ? "opening" : "local"));
  const [person, setPerson] = useState<Person | null>(null);
  const [info, setInfo] = useState<Record<string, Info>>({});
  const [sync, setSync] = useState<Sync>("saving");
  const [invite, setInvite] = useState(takeInvite);
  const [ready, setReady] = useState(false);
  const [trouble, setTrouble] = useState("");
  const cloud = useRef<Awaited<ReturnType<typeof loadCloud>> | null>(null);
  const latest = useRef(handlers);
  latest.current = handlers;

  const moveIn = async (who: Person) => {
    const mine = parseState(get(local, KEY))?.groups.filter((g) => !isSample(g)) ?? [];
    if (!mine.length) return;
    // New ids are fixed before sending, so a second try after a crash cannot make copies.
    const ids = JSON.parse(get(local, MOVING) ?? "{}") as Record<string, string>;
    for (const g of mine) ids[g.id] ??= newId();
    put(local, MOVING, JSON.stringify(ids));
    // "You" would be wrong on a friend's phone, so it becomes the person's first name.
    await cloud.current!.moveIn(mine.map((g) => ({
      ...g, id: ids[g.id]!, members: g.members.map((m) => (m.id === g.me && m.name === "You" ? { ...m, name: firstName(who) } : m)),
    })));
    put(local, KEY, JSON.stringify({ groups: [], active: "" }));
    put(local, MOVING, null);
    latest.current.onMessage(mine.length === 1 ? "Your group is now in your account" : `Your ${mine.length} groups are now in your account`);
  };

  /** Loads Firebase ahead of the tap, because a pop-up must open right after it. */
  const prepare = async () => {
    try {
      cloud.current ??= await loadCloud();
      cloud.current.start({
        onUser: (who) => {
          setPerson(who);
          const before = get(local, SIGNED_IN) === "1";
          put(local, SIGNED_IN, who ? "1" : null);
          if (who && !before) { setMode("opening"); latest.current.onSwitch(true); }
          if (who) moveIn(who).catch(() => latest.current.onMessage("Your groups from this browser could not be copied yet. They are safe here."));
          if (!who && before) { setMode("local"); setInfo({}); latest.current.onSwitch(false); }
          if (!who && !before) setMode("local");
        },
        onGroups: (groups, about, state) => { setInfo(about); setSync(state); setMode("cloud"); latest.current.onGroups(groups); },
        onError: (text) => latest.current.onMessage(text),
      });
      if (get(local, SIGNED_IN) === "1") return setReady(true);
      const reached = await cloud.current.loadGoogle();
      setTrouble(reached ? "" : navigator.onLine ? cloud.current.BLOCKED : "No internet connection. Try again when you are online.");
      setReady(reached);
    } catch {
      setTrouble("Sign-in could not load. Check your internet and try again.");
    }
  };
  useEffect(() => { if (wasSignedIn()) void prepare(); }, []);

  useEffect(() => {
    if (mode !== "cloud" || !invite) return;
    const token = invite;
    setInvite(null);
    put(session, INVITE, null);
    cloud.current!.join(token).then(
      (id) => (id ? latest.current.onJoined(id) : latest.current.onMessage("This invite link no longer works. Ask for a new one.")),
      () => latest.current.onMessage("You could not join. Check your internet and open the link again."));
  }, [mode, invite]);

  useEffect(() => {
    const offline = () => setSync("offline"), online = () => setSync("saving");
    addEventListener("offline", offline);
    addEventListener("online", online);
    return () => { removeEventListener("offline", offline); removeEventListener("online", online); };
  }, []);

  return {
    available: !!CONFIG, mode, person, info, sync, invite, ready, trouble, prepare: () => { setTrouble(""); return prepare(); },
    signIn: () => cloud.current!.signIn(),
    signOut: () => cloud.current!.leaveAccount(),
    push: (changes: Change[], before: Group[], after: Group[]) => { if (mode === "cloud") cloud.current!.push(changes, before, after); },
    makeInvite: (g: Group) => cloud.current!.makeInvite(g),
    stopInvite: (g: Group) => cloud.current!.stopInvite(g),
    object: (gid: string, e: Expense, reason: string) => void cloud.current!.object(gid, e, reason),
    withdraw: (gid: string, e: Expense) => void cloud.current!.withdraw(gid, e),
    claimPaid: (g: Group, p: Payment) => void cloud.current!.claimPaid(g.id, p, g.members),
    cancelClaim: (g: Group, p: Payment) => void cloud.current!.cancelClaim(g.id, p, g.members),
    claim: (...args: Parameters<Awaited<ReturnType<typeof loadCloud>>["claim"]>) => cloud.current!.claim(...args),
  };
}
export type Cloud = ReturnType<typeof useCloud>;
