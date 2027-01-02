import { initializeApp } from "firebase/app";
import {
  connectAuthEmulator, getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signInWithPopup, signOut, type User,
} from "firebase/auth";
import {
  arrayRemove, arrayUnion, collection, connectFirestoreEmulator, deleteDoc, deleteField, doc, FieldPath, getDoc, initializeFirestore,
  onSnapshot, persistentLocalCache, persistentMultipleTabManager, query, setDoc, updateDoc, waitForPendingWrites, where, writeBatch,
  type DocumentData,
} from "firebase/firestore";
import type { Change } from "./changes";
import { entriesFor, paymentEntry, readHistory, type Entry, type Line } from "./history";
import { groupObjections, isObjection, MAX_REASON, objectionId, printOf, type Objection, type ObjectionRecord } from "./objections";
import { sortPayments } from "./claims";
import { CONFIG, EMULATOR } from "./cloudConfig";
import { isExpense, isPayment } from "./store";
import type { Expense, Group, Member, Payment } from "./types";

export interface Person { uid: string; name: string; email: string; photo: string | null }
export type Sync = "synced" | "saving" | "offline";
/** What the cloud knows about a group beyond its accounts. */
export interface Info { owner: boolean; size: number; claimed: boolean; taken: string[]; invite: string | null; authors: Record<string, Author>; claims: Claim[]; objections: Record<string, Objection[]>; history: Line[]; /** The published rules accept history for this group. */ logging: boolean }
/** Someone says money was paid, but the person who should have it has not confirmed. It does not count yet. */
export interface Claim { payment: Payment; by: string; mine: boolean; denied: boolean }
/** Who added a record. "can" is whether the person signed in may change it. */
export interface Author { name: string; can: boolean }

export interface Listener {
  onUser: (person: Person | null) => void;
  onGroups: (groups: Group[], info: Record<string, Info>, sync: Sync) => void;
  onError: (text: string) => void;
}

const app = initializeApp(CONFIG!);
const auth = getAuth(app);
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
if (EMULATOR) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}

const groupRef = (id: string) => doc(db, "groups", id);
const uid = () => auth.currentUser!.uid;
const personOf = (u: User): Person => ({ uid: u.uid, name: u.displayName || u.email || "You", email: u.email ?? "", photo: u.photoURL });

/** When each record was made. It sets their order, and an edit or an Undo must not change it. */
const madeAt = new Map<string, number>();
let clock = 0;
const stampOf = (id: string) => {
  if (!madeAt.has(id)) madeAt.set(id, (clock = Math.max(clock + 1, Date.now())));
  return madeAt.get(id)!;
};
/**
 * A record is stored as text at expenses.<author>.<id>. Two people can then add at the same moment without a
 * clash, the security rules can tell whose record it is, and each one costs two index entries instead of dozens.
 */
const pack = (r: Expense | Payment, shownAs = r.id) => JSON.stringify({ at: stampOf(shownAs), r });
const packMember = (m: Member, order: number) => ({ name: m.name, order, ...(m.upi && { upi: m.upi }) });

/** Where each record on screen is stored. */
const places = new Map<string, { author: string; key: string; old: boolean }>();

/** The first version kept records without an author. They count as the owner's. */
const isOld = (key: string, value: unknown, uids: string[]) => typeof value === "string" && !uids.includes(key);

function unpack<T extends { id: string }>(map: unknown, owner: string, uids: string[], authors: Map<string, string>): T[] {
  const rows: { at: number; r: T }[] = [];
  const add = (author: string, key: string, text: unknown, old = false) => {
    try {
      const row = JSON.parse(text as string) as { at: number; r: T };
      if (row.r.id !== key || !Number.isFinite(row.at) || (old && authors.get(key) === author)) return;
      // Someone could save a record under an id that is already in use. Show both, so neither can hide the other.
      const id = authors.has(key) ? `${key}~${author}` : key;
      authors.set(id, author);
      places.set(id, { author, key, old });
      madeAt.set(id, row.at);
      rows.push({ at: row.at, r: { ...row.r, id } });
    } catch { /* skip a record that is not ours */ }
  };
  const entries = Object.entries((map ?? {}) as Record<string, unknown>).sort(([a], [b]) => Number(b === owner) - Number(a === owner));
  for (const [key, value] of entries) {
    if (isOld(key, value, uids)) add(owner, key, value, true);
    else if (value && typeof value === "object") for (const [id, text] of Object.entries(value)) add(key, id, text);
  }
  return rows.sort((a, b) => a.at - b.at || a.r.id.localeCompare(b.r.id)).map((x) => x.r);
}

function read(id: string, d: DocumentData): { group: Group; info: Info } {
  const members: Member[] = Object.entries((d.members ?? {}) as Record<string, { name?: unknown; order?: unknown; upi?: unknown }>)
    .sort(([a, x], [b, y]) => Number(x.order) - Number(y.order) || a.localeCompare(b))
    .map(([mid, m]) => ({ id: mid, name: String(m.name ?? "?"), ...(typeof m.upi === "string" && { upi: m.upi }) }));
  const uids = d.uids as string[], owner = d.owner as string, by = new Map<string, string>();
  const stored = unpack<Expense | ObjectionRecord>(d.expenses, owner, uids, by);
  const said = stored.filter(isObjection).map((r) => ({ ...r, author: by.get(r.id)! }));
  let expenses = stored.filter((r): r is Expense => !isObjection(r)), payments = unpack<Payment>(d.payments, owner, uids, by);
  // A person can be removed on one phone while another phone, offline, adds an expense with them.
  const used = [...expenses.flatMap((e) => [e.paidBy, ...Object.keys(e.split ?? {}), ...(e.bill?.items ?? []).flatMap((x) => x.who)]), ...payments.flatMap((p) => [p.from, p.to])];
  for (const mid of new Set(used)) if (typeof mid === "string" && !members.some((m) => m.id === mid)) members.push({ id: mid, name: "Removed person" });
  const ids = new Set(members.map((m) => m.id));
  expenses = expenses.filter((e) => isExpense(e, ids));
  payments = payments.filter((p) => isPayment(p, ids));
  const people = (d.people ?? {}) as Record<string, string>;
  const { counted, claims } = sortPayments(payments, { people, uids, owner, by, me: uid() }, (mid) => members.find((m) => m.id === mid)?.name);
  payments = counted;
  const taken = Object.entries(people).filter(([u]) => u !== uid() && (d.uids as string[]).includes(u)).map(([, mid]) => mid);
  const objections = groupObjections(said, expenses, uid(), (author) => members.find((m) => m.id === people[author])?.name ?? "Someone who left");
  const history = readHistory(d.log, uid(), (author) => members.find((m) => m.id === people[author])?.name ?? "Someone who left").filter((e) => e.kind !== "start");
  const logging = Object.keys((d.log ?? {}) as object).length > 0;
  const mine = people[uid()];
  const claimed = !!mine && ids.has(mine);
  const authors = Object.fromEntries([...by].map(([rid, author]) => [rid, {
    name: members.find((m) => m.id === people[author])?.name ?? (uids.includes(author) ? "a friend" : "someone who left"),
    can: author === uid() || (owner === uid() && !uids.includes(author)),
  }]));
  return {
    group: { id, name: String(d.name), me: claimed ? mine : (members.find((m) => !taken.includes(m.id)) ?? members[0]!).id, members, expenses, payments },
    info: { owner: d.owner === uid(), size: (d.uids as string[]).length, claimed, taken, invite: (d.invite as string | null | undefined) ?? null, authors, claims, objections, history, logging },
  };
}

function write(g: Group): DocumentData {
  return {
    v: 1, name: g.name, owner: uid(), uids: [uid()], people: { [uid()]: g.me }, invite: null, createdAt: stampOf(g.id),
    members: Object.fromEntries(g.members.map((m, i) => [m.id, packMember(m, i)])),
    expenses: { [uid()]: Object.fromEntries(g.expenses.map((e) => [e.id, pack(e)])) },
    payments: { [uid()]: Object.fromEntries(g.payments.map((p) => [p.id, pack(p)])) },
  };
}

/** The owner's app moves records from the first version under the owner's name, once. */
const upgraded = new Set<string>();
/** Returns true while there is something to move. */
function upgrade(id: string, d: DocumentData): boolean {
  const fields = (["expenses", "payments"] as const).flatMap((list) => Object.entries((d[list] ?? {}) as Record<string, unknown>)
    .filter(([key, value]) => isOld(key, value, d.uids as string[]))
    .flatMap(([key, value]) => [new FieldPath(list, key), deleteField(), new FieldPath(list, uid(), key), value]));
  if (!fields.length) return false;
  if (d.owner !== uid() || upgraded.has(id)) return true;
  upgraded.add(id);
  // The rules want a line of history with every move, once there is history.
  const line: Entry = { at: Date.now(), kind: "start" };
  if (Object.keys((d.log ?? {}) as object).length) fields.push(new FieldPath("log", uid(), `${line.at.toString(36)}moved`), JSON.stringify(line));
  void updateDoc(groupRef(id), fields[0] as FieldPath, fields[1], ...fields.slice(2)).catch(() => { /* tried again next time */ });
  return true;
}

export const claimPaid = (gid: string, p: Payment, members: Member[]) =>
  report(updateDoc(groupRef(gid), new FieldPath("payments", uid(), p.id), pack(p), ...logFields(gid, [paymentEntry(p.denied ? "deny" : "claim", p, members)])));
export const cancelClaim = (gid: string, p: Payment, members: Member[]) =>
  report(updateDoc(groupRef(gid), new FieldPath("payments", uid(), p.id), deleteField(), ...logFields(gid, [paymentEntry("cancel", p, members)])));

export const object = (gid: string, e: Expense, reason: string) => {
  const record: ObjectionRecord = { id: objectionId(e.id), objection: { to: e.id, reason: reason.trim().slice(0, MAX_REASON), print: printOf(e) } };
  return report(updateDoc(groupRef(gid), new FieldPath("expenses", uid(), record.id), JSON.stringify({ at: Date.now(), r: record }),
    ...logFields(gid, [{ at: Date.now(), kind: "object", id: e.id, about: e.title, was: [["Reason", "", record.objection.reason]] }])));
};
export const withdraw = (gid: string, e: Expense) =>
  report(updateDoc(groupRef(gid), new FieldPath("expenses", uid(), objectionId(e.id)), deleteField(), ...logFields(gid, [{ at: Date.now(), kind: "withdraw", id: e.id, about: e.title }])));

/** Lines for the history, to go out in the same write as the change they describe. */
let lineCount = 0;
const logFields = (gid: string, entries: Entry[]): unknown[] => (info[gid]?.logging ? entries : [])
  .flatMap((e) => [new FieldPath("log", uid(), `${e.at.toString(36)}${(lineCount++).toString(36)}${Math.random().toString(36).slice(2, 6)}`), JSON.stringify(e)]);

/**
 * Starts the history of a group with a first line. If the project still has older security rules this is
 * refused, nothing else is affected, and it is tried again next time.
 */
const begun = new Set<string>();
function beginHistory(id: string, d: DocumentData) {
  if (begun.has(id) || Object.keys((d.log ?? {}) as object).length) return;
  begun.add(id);
  const line: Entry = { at: Date.now(), kind: "start" };
  updateDoc(groupRef(id), new FieldPath("log", uid(), `${line.at.toString(36)}start`), JSON.stringify(line)).catch(() => { /* older rules */ });
}

let listener: Listener;
let stop: (() => void) | null = null;
let info: Record<string, Info> = {};

function listen() {
  let late: ReturnType<typeof setTimeout> | undefined;
  const q = query(collection(db, "groups"), where("uids", "array-contains", uid()));
  const off = onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
    clearTimeout(late);
    const emit = () => {
      const all = snap.docs.filter((x) => Object.keys((x.data().members ?? {}) as object).length)
        .sort((a, b) => a.data().createdAt - b.data().createdAt).map((x) => read(x.id, x.data()));
      if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) snap.docs.forEach((x) => { if (!upgrade(x.id, x.data())) beginHistory(x.id, x.data()); });
      info = Object.fromEntries(all.map((x) => [x.group.id, x.info]));
      const waiting = snap.metadata.hasPendingWrites || snap.metadata.fromCache;
      listener.onGroups(all.map((x) => x.group), info, !navigator.onLine ? "offline" : waiting ? "saving" : "synced");
    };
    // An empty cache says nothing yet. Give the server a moment before showing "no groups".
    if (snap.metadata.fromCache && snap.empty && navigator.onLine) late = setTimeout(emit, 5000);
    else emit();
  }, () => listener.onError("Your groups could not be loaded. Check your internet and open Hisaab again."));
  stop = () => { clearTimeout(late); off(); stop = null; };
}

let started = false;
export function start(l: Listener) {
  listener = l;
  if (started) return;
  started = true;
  onAuthStateChanged(auth, (u) => {
    stop?.();
    listener.onUser(u && personOf(u));
    if (u) listen();
  });
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * Google's pop-up needs a script from apis.google.com. On a weak connection the first try can fail, and
 * Firebase then reports only "internal-error". Loading it ahead, with retries, avoids that.
 */
export async function loadGoogle(): Promise<boolean> {
  const there = () => !!(window as { gapi?: { load?: unknown } }).gapi?.load;
  for (const pause of [0, 1000, 2500]) {
    await wait(pause);
    if (EMULATOR || there()) return true;
    const loaded = await new Promise<boolean>((done) => {
      const script = Object.assign(document.createElement("script"), { src: "https://apis.google.com/js/api.js", async: true });
      const timer = setTimeout(() => done(false), 12_000);
      script.onload = () => { clearTimeout(timer); done(there()); };
      script.onerror = () => { clearTimeout(timer); script.remove(); done(false); };
      document.head.append(script);
    });
    if (loaded) return true;
  }
  return false;
}
export const BLOCKED = "This phone could not reach Google's sign-in. Check your internet, or switch off VPN, ad blocker or Private DNS for a moment, and try again.";

/** Returns a message to show, or null if it worked or the person changed their mind. */
export async function signIn(): Promise<string | null> {
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    const test = EMULATOR && (window as { testAccount?: string }).testAccount;
    if (test) await signInWithCredential(auth, GoogleAuthProvider.credential(test));
    else await signInWithPopup(auth, provider);
    return null;
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request" || code === "auth/user-cancelled") return null;
    if (code === "auth/popup-blocked") return "Your browser blocked the Google window. Allow pop-ups for this site and try again.";
    if (code === "auth/network-request-failed" || code === "auth/internal-error") return navigator.onLine ? BLOCKED : "No internet connection. Try again when you are online.";
    if (code === "auth/operation-not-supported-in-this-environment") return "Google sign-in does not work in this app's browser. Open Hisaab in Chrome or Safari.";
    return `Google sign-in did not work${code ? ` (${code.replace("auth/", "")})` : ""}. Try again.`;
  }
}

/** False if some changes have not reached the server, because signing out would strand them on this device. */
export async function leaveAccount(): Promise<boolean> {
  const sent = await Promise.race([waitForPendingWrites(db).then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 4000))]);
  if (!sent) return false;
  stop?.();
  await signOut(auth);
  return true;
}

const report = (work: Promise<unknown>) => work.catch(() => listener.onError("That change was not accepted, so it was taken back."));

export function push(changes: Change[], before: Group[], after: Group[]) {
  for (const id of new Set(changes.map((c) => c.group))) {
    const mine = changes.filter((c) => c.group === id);
    const meta = mine.find((c) => c.kind === "group");
    const group = after.find((g) => g.id === id);
    if (meta && !meta.after) { void report(removeGroup(id)); continue; }
    if (!group) continue;
    if (meta && !meta.before) { void report(setDoc(groupRef(id), write(group))); continue; }
    const fields: [FieldPath, unknown][] = [];
    for (const c of mine) {
      if (c.kind !== "group") {
        const { author, key, old } = places.get(c.id) ?? { author: uid(), key: c.id, old: false };
        const list = c.kind === "expense" ? "expenses" : "payments";
        if (old) fields.push([new FieldPath(list, key), deleteField()]);
        fields.push([new FieldPath(list, author, key), c.after ? pack({ ...c.after, id: key }, c.id) : deleteField()]);
        continue;
      }
      const a = c.before!, b = c.after!;
      if (a.name !== b.name) fields.push([new FieldPath("name"), b.name]);
      if (a.me !== b.me) fields.push([new FieldPath("people", uid()), b.me]);
      for (const m of a.members) if (!b.members.some((x) => x.id === m.id)) fields.push([new FieldPath("members", m.id), deleteField()]);
      b.members.forEach((m, i) => {
        if (JSON.stringify(m) !== JSON.stringify(a.members.find((x) => x.id === m.id))) fields.push([new FieldPath("members", m.id), packMember(m, i)]);
      });
    }
    const [first, ...rest] = fields;
    if (first) void report(updateDoc(groupRef(id), first[0], first[1], ...rest.flat(), ...logFields(id, entriesFor(mine, before.find((g) => g.id === id), group))));
  }
}

/** The owner deletes the group for everyone. Anyone else only leaves it. */
async function removeGroup(id: string) {
  const known = info[id];
  if (known && !known.owner) return updateDoc(groupRef(id), new FieldPath("uids"), arrayRemove(uid()), new FieldPath("people", uid()), deleteField());
  if (known?.invite) await deleteDoc(doc(db, "invites", known.invite));
  return deleteDoc(groupRef(id));
}

/** Copies groups made before signing in to the account. Resolves once the server has them. */
export async function moveIn(groups: Group[]) {
  const batch = writeBatch(db);
  groups.forEach((g) => batch.set(groupRef(g.id), write(g)));
  await batch.commit();
}

export async function makeInvite(group: Group): Promise<string> {
  const known = info[group.id]?.invite;
  if (known) return known;
  const token = Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, "0")).join("");
  const batch = writeBatch(db);
  batch.set(doc(db, "invites", token), { gid: group.id, name: group.name, by: uid() });
  batch.update(groupRef(group.id), { invite: token });
  await batch.commit();
  return token;
}

export async function stopInvite(group: Group) {
  const token = info[group.id]?.invite;
  if (!token) return;
  const batch = writeBatch(db);
  batch.delete(doc(db, "invites", token));
  batch.update(groupRef(group.id), { invite: null });
  await batch.commit();
}

/** Returns the id of the group, or null if the invite is no longer valid. */
export async function join(token: string): Promise<string | null> {
  const invite = await getDoc(doc(db, "invites", token));
  const gid = invite.data()?.gid as string | undefined;
  if (!gid) return null;
  if (!info[gid]) await updateDoc(groupRef(gid), { uids: arrayUnion(uid()), joined: token });
  return gid;
}

/** Says which person in the group is the one signed in. */
export const claim = (gid: string, member: Member, isNew: boolean, order: number) =>
  updateDoc(groupRef(gid), new FieldPath("people", uid()), member.id, ...(isNew ? [new FieldPath("members", member.id), packMember(member, order)] : []),
    ...logFields(gid, [{ at: Date.now(), kind: "join" }]));
