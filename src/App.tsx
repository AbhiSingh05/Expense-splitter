import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AccountDialog, SYNC } from "./components/AccountDialog";
import { AboutDialog } from "./components/AboutDialog";
import { Avatar } from "./components/Avatar";
import { BackupDialog } from "./components/BackupDialog";
import { BottomNav, type View } from "./components/BottomNav";
import { CategoryIcon } from "./components/CategoryIcon";
import { Cross } from "./components/Dialog";
import { ExpenseView } from "./components/ExpenseView";
import { ExpenseDialog } from "./components/ExpenseDialog";
import { blankGroup, GroupDialog, type GroupDraft } from "./components/GroupDialog";
import { Footer } from "./components/Footer";
import { GroupsSheet } from "./components/GroupsSheet";
import { HistoryDialog } from "./components/History";
import { InviteDialog } from "./components/InviteDialog";
import { Logo } from "./components/Logo";
import { PaymentDialog, type PaymentDraft } from "./components/PaymentDialog";
import { ScanDialog } from "./components/ScanDialog";
import { ShareDialog } from "./components/ShareDialog";
import { Spending } from "./components/Spending";
import { SwipeRow } from "./components/SwipeRow";
import { ObjectionTag } from "./components/Objections";
import { Petals, Toran } from "./components/Toran";
import { UpiDialog, type UpiDraft } from "./components/UpiDialog";
import { SplitScene, Welcome } from "./components/Welcome";
import { WhoDialog } from "./components/WhoDialog";
import { apply, diff, invert, type Change } from "./lib/changes";
import { firstName, useCloud, wasSignedIn } from "./lib/useCloud";
import { rightTo, type Right } from "./lib/claims";
import type { Claim } from "./lib/cloud";
import type { Line } from "./lib/history";
import type { Objection } from "./lib/objections";
import { isUpiId } from "./lib/upi";
import { blankDraft, draftFrom, newId, today, type ExpenseDraft } from "./lib/draft";
import { balancesOf, settle, sharesOf } from "./lib/ledger";
import { formatMoney, moneyInput } from "./lib/money";
import { fingerprint, isDemo, loadMark, saveMark } from "./lib/backup";
import { canMove, useCountUp, useFlip } from "./lib/motion";
import { KEY, load, parseState, sampleState, save, summaryText } from "./lib/store";
import { type Expense, type Group, type Payment, type State } from "./lib/types";

type Open =
  | { kind: "expense"; draft: ExpenseDraft }
  | { kind: "view"; id: string }
  | { kind: "scan"; draft: ExpenseDraft }
  | { kind: "groups" }
  | { kind: "backup" }
  | { kind: "group"; draft: GroupDraft }
  | { kind: "payment"; draft: PaymentDraft }
  | { kind: "upi"; draft: UpiDraft }
  | { kind: "share" }
  | { kind: "about" }
  | { kind: "account" }
  | { kind: "history"; since: number }
  | { kind: "invite" }
  | { kind: "who" };
/** Chrome's install prompt, which TypeScript does not know about. */
type InstallEvent = Event & { prompt: () => Promise<unknown> };

const dateLabel = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y!, m! - 1, d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
};

/** "Thu, Dec" beside the big day number. */
const dayParts = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y!, m! - 1, d);
  return `${date.toLocaleDateString("en-IN", { weekday: "short" })}, ${date.toLocaleDateString("en-IN", { month: "short" })}`;
};

const ACTIVE = "hisaab.active";
const lastGroup = () => { try { return localStorage.getItem(ACTIVE) ?? ""; } catch { return ""; } };

/** What to put back, and the group that was open at the time. */
interface Undo { changes: Change[]; active: string }

/** When this person last opened a group's history on this device. */
const readSeen = (key: string) => { try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; } };

export default function App() {
  const [state, setState] = useState<State>(() => (wasSignedIn() ? { groups: [], active: lastGroup() } : load()));
  const [open, setOpen] = useState<Open | null>(null);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>("balances");
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: Undo } | null>(null);
  const [stored, setStored] = useState(true);
  const [petals, setPetals] = useState(0);
  useEffect(() => {
    if (!petals) return;
    const timer = setTimeout(() => setPetals(0), 4800);
    return () => clearTimeout(timer);
  }, [petals]);

  const cloud = useCloud({
    onGroups: (groups) => setState((now) => ({ ...now, groups })),
    onSwitch: (signedIn) => {
      setToast(null);
      setQuery("");
      setOpen(null);
      setState(signedIn ? { groups: [], active: lastGroup() } : load());
    },
    onJoined: (active) => { setState((now) => ({ ...now, active })); setView("balances"); setOpen({ kind: "who" }); },
    onMessage: (text) => setToast({ text }),
  });
  const mode = cloud.mode;
  useEffect(() => { if (cloud.invite && mode === "local") setOpen({ kind: "account" }); }, [cloud.invite, mode]);

  useEffect(() => {
    if (mode === "local") return setStored(save(state));
    setStored(true);
    try { if (state.active) localStorage.setItem(ACTIVE, state.active); } catch { /* only a convenience */ }
  }, [state, mode]);
  useEffect(() => {
    if (mode !== "local") return;
    const sync = (e: StorageEvent) => {
      const next = e.key === KEY ? parseState(e.newValue) : null;
      if (next) setState((now) => ({ ...next, active: now.active }));
    };
    addEventListener("storage", sync);
    return () => removeEventListener("storage", sync);
  }, [mode]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 7000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const offer = (e: Event) => { e.preventDefault(); setInstall(e as InstallEvent); };
    const done = () => setInstall(null);
    addEventListener("beforeinstallprompt", offer);
    addEventListener("appinstalled", done);
    return () => { removeEventListener("beforeinstallprompt", offer); removeEventListener("appinstalled", done); };
  }, []);
  useEffect(() => { scrollTo(0, 0); }, [view]);

  const group = state.groups.find((g) => g.id === state.active) ?? state.groups[0];

  const about = group && cloud.info[group.id];
  const shared = mode === "cloud" && (about?.size ?? 1) > 1;

  /** In a shared group, people can change only what they added. The server enforces it too. */
  const canEdit = (id: string) => mode !== "cloud" || (about?.authors[id]?.can ?? true);
  const objections = about?.objections ?? {};
  const history = about?.history ?? [];
  const seenKey = `hisaab.seen.${group?.id}`;
  const [seen, setSeen] = useState<Record<string, number>>({});
  const seenAt = (group && seen[group.id]) ?? readSeen(seenKey);
  const openHistory = () => {
    setOpen({ kind: "history", since: seenAt });
    const now = Math.max(Date.now(), history[0]?.at ?? 0);
    setSeen({ ...seen, [group!.id]: now });
    try { localStorage.setItem(seenKey, String(now)); } catch { /* only a convenience */ }
  };
  const disputed = group?.expenses.filter((e) => objections[e.id]) ?? [];
  const viewed = open?.kind === "view" ? group?.expenses.find((e) => e.id === open.id) : undefined;

  // A friend deleted this group while a form for it was open.
  const showing = useRef(group?.id);
  useEffect(() => {
    if (showing.current !== group?.id) setOpen((o) => (o && ["expense", "scan", "view", "payment", "upi", "share", "invite", "history"].includes(o.kind) ? null : o));
    showing.current = group?.id;
  }, [group?.id]);

  /** Every change to the accounts goes through here, and on to the other devices. Returns what Undo needs. */
  const mutate = (next: State): Undo => {
    const changes = diff(state.groups, next.groups);
    setState((now) => ({ active: next.active, groups: apply(now.groups, changes) }));
    cloud.push(changes, state.groups, next.groups);
    return { changes, active: state.active };
  };
  const undo = ({ changes, active }: Undo) => {
    const back = invert(changes);
    const groups = apply(state.groups, back);
    setState((now) => ({ ...now, groups: apply(now.groups, back), active: groups.some((g) => g.id === active) ? active : groups[0]?.id ?? "" }));
    cloud.push(back, state.groups, groups);
    setToast(null);
  };
  const commit = (next: State, text: string) => {
    setToast({ text, undo: mutate(next) });
    setOpen(null);
  };
  const edit = (change: (g: Group) => Group, text: string) =>
    commit({ ...state, groups: state.groups.map((g) => (g.id === group!.id ? change(g) : g)) }, text);

  /** Who may say that money was paid. Without an account, everything is one person's own notes. */
  const right = (from: string, to: string) => (mode === "cloud" && about ? rightTo(from, to, group!.me, about.owner, about.taken) : "record" as const);
  const receiver = (p: Payment) => group!.members.find((m) => m.id === p.to)!.name;

  const recordPayment = (p: Payment) => {
    if (right(p.from, p.to) === "claim") {
      cloud.claimPaid(group!, p);
      setOpen(null);
      return setToast({ text: `${receiver(p)} will be asked to confirm` });
    }
    const paid = { ...group!, payments: [...group!.payments, p] };
    if (!settle(balancesOf(paid)).length) setPetals((n) => n + 1);
    edit(() => paid, "Payment recorded");
  };
  /** UPI payments are saved at once, while the dialog shows a receipt. Undo and petals wait until it closes. */
  const fromUpi = useRef<Undo | undefined>(undefined);
  const recordUpi = (p: Payment) => {
    setToast(null);
    fromUpi.current = undefined;
    if (right(p.from, p.to) === "claim") return cloud.claimPaid(group!, p);
    fromUpi.current = mutate({ ...state, groups: state.groups.map((g) => (g.id === group!.id ? { ...g, payments: [...g.payments, p] } : g)) });
  };
  const closeUpi = (recorded: boolean) => {
    setOpen(null);
    if (!recorded || !fromUpi.current) return;
    setToast({ text: "Payment recorded", undo: fromUpi.current });
    if (!settle(balancesOf(group!)).length) setPetals((n) => n + 1);
  };
  const answer = (c: Claim, yes: boolean) => {
    const { from, to, amount, date, ref } = c.payment;
    const reply: Payment = { id: newId(), from, to, amount, date, ...(ref && { ref }), claim: c.payment.id };
    if (yes) return recordPayment(reply);
    cloud.claimPaid(group!, { ...reply, denied: true });
    setToast({ text: `${c.by} will see that it has not arrived` });
  };
  /** Saved while typing, because opening a UPI app can close this page. */
  const rememberUpi = (id: string, upi: string) => {
    if (about?.taken.includes(id)) return; // only they can change their own ID
    const old = group!.members.find((m) => m.id === id)?.upi ?? "";
    if (upi === old || (upi && !isUpiId(upi))) return;
    setToast(null); // an older Undo would bring the old ID back
    mutate({
      ...state,
      groups: state.groups.map((g) => (g.id !== group!.id ? g
        : { ...g, members: g.members.map((m) => (m.id === id ? { ...m, upi: upi || undefined } : m)) })),
    });
  };

  const saveGroup = (d: GroupDraft) => {
    if (d.id) return edit((g) => ({ ...g, name: d.name, me: d.me, members: d.members }), "Group saved");
    const id = newId();
    setQuery("");
    setView("balances");
    commit({
      active: id,
      groups: [...state.groups, { id, name: d.name, me: d.me, members: d.members, expenses: [], payments: [] }],
    }, `${d.name} created`);
  };

  const [mark, setMark] = useState(loadMark);
  const print = useMemo(() => fingerprint(state), [state]);
  const backupDay = mark && dateLabel(today(new Date(mark.at)));
  const backupStatus = !mark ? "Not backed up yet." : mark.print === print ? `Backed up on ${backupDay}.` : `Changed since the backup on ${backupDay}.`;
  const openNewGroup = (name = "") => {
    const draft = { ...blankGroup(), name };
    if (cloud.person) draft.members[0]!.name = firstName(cloud.person);
    setOpen({ kind: "group", draft });
  };
  const openBackup = () => setOpen({ kind: "backup" });

  const pick = (active: string) => { setState({ ...state, active }); setQuery(""); setToast(null); setOpen(null); };
  const addExpense = () => setOpen({ kind: "expense", draft: blankDraft(group!) });

  return (
    <div className="app" data-view={group ? view : "balances"} data-empty={group ? undefined : ""}>
      <div className="band">
        <nav aria-label="Groups">
          <Logo />
          <Tabs groups={state.groups} active={group?.id}
            onPick={pick} onNew={() => openNewGroup()} />
          {group && <button className="switch" aria-haspopup="dialog" onClick={() => setOpen({ kind: "groups" })}>
            <span>{group.name}</span><svg viewBox="0 0 24 24" role="img" aria-label="Change group"><path d="M6 9l6 6 6-6" /></svg></button>}
          {cloud.available && <button className="me" aria-label={cloud.person ? `Your account. ${SYNC[cloud.sync]}` : undefined} onClick={() => setOpen({ kind: "account" })}>
            {cloud.person ? <>{cloud.person.photo ? <img src={cloud.person.photo} alt="" width="40" height="40" referrerPolicy="no-referrer" /> : <span className="letter">{cloud.person.name[0]!.toUpperCase()}</span>}<i className={cloud.sync} /></>
              : mode === "opening" ? <span className="letter">…</span>
              : <><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c.8-4 3.700-6 7.500-6s6.700 2 7.500 6" /></svg><span>Sign in</span></>}
          </button>}
        </nav>
        <Toran />
        {group ? <Hero group={group} onEdit={() => setOpen({ kind: "group", draft: { id: group.id, name: group.name, me: group.me, members: group.members } })}
          onAdd={addExpense} onInvite={cloud.available ? () => setOpen({ kind: mode === "cloud" ? "invite" : "account" }) : null} />
          : mode === "opening" ? <header className="hero empty"><div role="status"><h1>Opening your groups…</h1><p>Getting the latest from your account.</p></div></header>
          : <header className="hero empty"><div><h1>Start a shared account</h1><p>Make a group for a trip, a flat or a dinner.</p>
            <button className="add" onClick={() => openNewGroup()}>New group</button>
            <button className="line" onClick={openBackup}>Restore a backup</button></div><SplitScene /></header>}
      </div>

      {group && isDemo(group) && (
        <section className="demo" aria-label="About this sample">
          <p><b>This is a sample group.</b> Try anything here. It is not anyone's real data.</p>
          <div>
            <button className="own" onClick={() => openNewGroup()}>Make my own group</button>
            <button onClick={() => {
              const groups = state.groups.filter((g) => !isDemo(g));
              commit({ groups, active: groups[0]?.id ?? "" }, "Sample groups removed");
            }}>Remove samples</button>
          </div>
        </section>
      )}
      {!stored && <p className="notice" role="status">This browser is blocking storage, so your changes will be lost when you close the page.</p>}

      {group && (
        <main>
          <Settle group={group} claims={about?.claims ?? []} disputed={disputed.reduce((sum, e) => sum + e.amount, 0)} right={right} onAnswer={answer} onCancel={(p) => cloud.cancelClaim(group, p)} query={query} onPick={(q) => { setQuery(q); if (q) setView("expenses"); }} onShare={() => setOpen({ kind: "share" })} onUpi={(draft) => setOpen({ kind: "upi", draft })} onPay={(draft) => setOpen({ kind: "payment", draft })} onMessage={(text) => setToast({ text })} />
          <Records group={group} query={query} onQuery={setQuery}
            canEdit={canEdit} shared={shared} objections={objections}
            history={mode === "cloud" ? history : null} unread={history.filter((h) => !h.mine && h.at > seenAt).length} onHistory={openHistory}
            onOpen={(e) => setOpen(canEdit(e.id) ? { kind: "expense", draft: draftFrom(e, group.members) } : { kind: "view", id: e.id })}
            onRemove={(id) => edit((g) => ({ ...g, expenses: g.expenses.filter((e) => e.id !== id) }), "Expense deleted")}
            onRemovePayment={(id) => edit((g) => ({ ...g, payments: g.payments.filter((p) => p.id !== id) }), "Payment deleted")} />
        </main>
      )}
      {!group && mode !== "opening" && (
        <Welcome onStart={openNewGroup} onSignIn={cloud.available && mode === "local" ? () => setOpen({ kind: "account" }) : null}
          onSample={mode === "local" ? () => commit(sampleState(), "Sample groups added") : null} />
      )}
      {mode !== "opening" && <Footer synced={mode === "cloud"} status={backupStatus} onBackup={openBackup} onAbout={() => setOpen({ kind: "about" })}
        onInstall={install && (() => { void install.prompt(); setInstall(null); })} />}

      {group && <BottomNav view={view} due={settle(balancesOf(group)).length} flagged={disputed.filter((e) => about?.authors[e.id]?.can).length} onView={setView} onAdd={addExpense} />}

      {open?.kind === "groups" && (
        <GroupsSheet groups={state.groups} active={group?.id} onClose={() => setOpen(null)} onPick={pick}
          onBackup={openBackup} onNew={() => openNewGroup()} />
      )}
      {open?.kind === "backup" && (
        <BackupDialog state={state} synced={mode === "cloud"} status={backupStatus} upToDate={mark?.print === print} onClose={() => setOpen(null)}
          onSaved={() => { const next = { at: new Date().toISOString(), print }; saveMark(next); setMark(next); }}
          onRestore={(next, text) => { setQuery(""); setView("balances"); commit(next, text); }} />
      )}

      {viewed && group && <ExpenseView expense={viewed} group={group} author={about?.authors[viewed.id]?.name ?? "a friend"} day={dateLabel(viewed.date)} objections={objections[viewed.id] ?? []} history={history.filter((h) => h.id === viewed.id)}
        onObject={(reason) => { cloud.object(group.id, viewed, reason); setToast({ text: "Objection sent" }); }} onWithdraw={() => cloud.withdraw(group.id, viewed)} onClose={() => setOpen(null)} />}
      {open?.kind === "scan" && group && <ScanDialog draft={open.draft} members={group.members} onDone={(draft) => setOpen({ kind: "expense", draft })}
        onClose={() => setOpen({ kind: "expense", draft: open.draft })} />}
      {open?.kind === "expense" && group && (
        <ExpenseDialog objections={(open.draft.id && objections[open.draft.id]) || []} draft={open.draft} members={group.members} onClose={() => setOpen(null)}
          onChange={(draft) => setOpen({ kind: "expense", draft })} onScan={() => setOpen({ kind: "scan", draft: open.draft })}
          onSave={(x) => { setView("expenses"); setQuery(""); edit((g) => ({
            ...g, expenses: g.expenses.some((e) => e.id === x.id) ? g.expenses.map((e) => (e.id === x.id ? x : e)) : [...g.expenses, x],
          }), open.draft.id ? "Expense saved" : `${x.title} added`); }}
          onDelete={(id) => edit((g) => ({ ...g, expenses: g.expenses.filter((e) => e.id !== id) }), "Expense deleted")} />
      )}
      {open?.kind === "group" && (
        <GroupDialog draft={open.draft} group={open.draft.id ? group : undefined} taken={about?.taken ?? []}
          ending={!shared ? null : about!.owner ? "delete" : "leave"} onClose={() => setOpen(null)}
          onChange={(draft) => setOpen({ kind: "group", draft })} onSave={saveGroup}
          onDelete={() => {
            const groups = state.groups.filter((g) => g !== group);
            const next = { groups, active: groups[0]?.id ?? "" };
            if (!shared) return commit(next, `${group!.name} deleted`);
            mutate(next); // others are in this group, so it cannot simply be put back
            setOpen(null);
            setToast({ text: about!.owner ? `${group!.name} deleted for everyone` : `You left ${group!.name}` });
          }} />
      )}
      {open?.kind === "payment" && group && (
        <PaymentDialog right={right} draft={open.draft} members={group.members} onClose={() => setOpen(null)}
          onChange={(draft) => setOpen({ kind: "payment", draft })}
          onSave={recordPayment} />
      )}
      {open?.kind === "history" && group && <HistoryDialog events={history} group={group} since={open.since} onClose={() => setOpen(null)} />}
      {open?.kind === "account" && <AccountDialog cloud={cloud} onClose={() => setOpen(null)} />}
      {open?.kind === "invite" && group && mode === "cloud" && <InviteDialog group={group} cloud={cloud} onClose={() => setOpen(null)} />}
      {group && mode === "cloud" && about && !about.claimed && (!open || open.kind === "who")
        && <WhoDialog key={group.id} group={group} cloud={cloud} onDone={() => setOpen(null)} />}
      {open?.kind === "about" && <AboutDialog onClose={() => setOpen(null)} />}
      {open?.kind === "share" && group && <ShareDialog group={group} taken={about?.taken ?? []} onUpi={rememberUpi} onClose={() => setOpen(null)} />}
      {open?.kind === "upi" && group && (
        <UpiDialog asks={right(open.draft.from, open.draft.to) === "claim"} draft={open.draft} group={group} taken={about?.taken ?? []} onRecord={recordUpi} onClose={closeUpi}
          onChange={(draft) => { setOpen({ kind: "upi", draft }); rememberUpi(draft.to, draft.upi.trim()); }} />
      )}

      <div className="toast" role="status">
        {toast && <p key={toast.text}>{toast.text}{toast.undo && <button onClick={() => undo(toast.undo!)}>Undo</button>}</p>}
      </div>
      {petals > 0 && <Petals key={petals} />}
    </div>
  );
}

const nameIn = (group: Group) => (id: string) => group.members.find((m) => m.id === id)?.name ?? "?";

interface TabsProps { groups: Group[]; active: string | undefined; onPick: (id: string) => void; onNew: () => void }

/** "+₹430" to get back, "−₹120" to pay. */
const netLabel = (group: Group) => {
  const net = balancesOf(group)[group.me] ?? 0;
  return net ? `${net > 0 ? "+" : "−"}${formatMoney(Math.abs(net))}` : "Settled";
};

/** Group switcher. One white pill slides to the open group. The edges fade when more groups are out of sight. */
function Tabs({ groups, active, onPick, onNew }: TabsProps) {
  const box = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const track = box.current;
    const tab = track?.querySelector<HTMLElement>("[aria-current]");
    if (!track || !tab) return;
    const fade = () => {
      track.classList.toggle("before", track.scrollLeft > 4);
      track.classList.toggle("after", track.scrollLeft + track.clientWidth < track.scrollWidth - 4);
    };
    const place = () => {
      pill.current!.style.width = `${tab.offsetWidth}px`;
      pill.current!.style.transform = `translateX(${tab.offsetLeft}px)`;
      fade();
    };
    place();
    track.scrollTo({ left: tab.offsetLeft - (track.clientWidth - tab.offsetWidth) / 2, behavior: canMove() ? "smooth" : "auto" });
    const resize = new ResizeObserver(place); // the web font or the window can change the width later
    resize.observe(tab);
    resize.observe(track);
    track.addEventListener("scroll", fade, { passive: true });
    return () => { resize.disconnect(); track.removeEventListener("scroll", fade); };
  }, [active, groups]);
  return (
    <div className="tabs">
      {groups.length > 0 && (
        <div className="track" ref={box}>
          <i className="pill" ref={pill} />
          {groups.map((g) => (
            <button key={g.id} aria-current={g.id === active ? "page" : undefined} title={g.name} onClick={() => onPick(g.id)}>
              <span>{g.name}</span><small>{isDemo(g) && <mark>Sample</mark>}{netLabel(g)}</small></button>
          ))}
        </div>
      )}
      <button className="new" onClick={onNew}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>New group</button>
    </div>
  );
}

function Hero({ group, onEdit, onAdd, onInvite }: { group: Group; onEdit: () => void; onAdd: () => void; onInvite: (() => void) | null }) {
  const balances = balancesOf(group);
  const mine = balances[group.me] ?? 0;
  const total = group.expenses.reduce((sum, e) => sum + e.amount, 0);
  const most = Math.max(1, ...Object.values(balances).map(Math.abs));
  const meName = nameIn(group)(group.me);
  const you = meName === "You";
  const figure = useCountUp(Math.abs(mine), formatMoney);
  const list = useFlip<HTMLUListElement>(group.id);
  return (
    <header className="hero">
      <div>
        <h1>{group.name}</h1>
        <p className="mine">
          <span>{mine > 0 ? `${meName} ${you ? "get" : "gets"} back` : mine < 0 ? `${meName} ${you ? "owe" : "owes"}` : `${meName} ${you ? "are" : "is"} settled up`}</span>
          <b><span className="sr">{formatMoney(Math.abs(mine))}</span><span ref={figure} aria-hidden="true" /></b>
        </p>
        <p>{formatMoney(total)} spent by {group.members.length} people</p>
        <div className="actions">
          <button className="add" onClick={onAdd}>Add expense</button>
          {onInvite && <button className="line invite" onClick={onInvite}>Invite</button>}
          <button className="line" onClick={onEdit}>Edit group</button>
        </div>
      </div>
      <section aria-label="Balances">
        <div className="sides" aria-hidden="true"><span>Owes</span><span>Gets back</span></div>
        <ul className="balances" key={group.id} ref={list}>
          {[...group.members].sort((a, b) => balances[b.id]! - balances[a.id]!).map((m) => {
            const net = balances[m.id]!;
            return (
              <li key={m.id} data-flip={m.id} className={net > 0 ? "plus" : net < 0 ? "minus" : "zero"}>
                <i style={{ width: `${(Math.abs(net) / most) * 50}%` }} />
                <div><Avatar members={group.members} id={m.id} />
                  <p><b>{m.name}</b> <span className="sr">{net > 0 ? "gets back" : net < 0 ? "owes" : ""}</span> <em>{net ? formatMoney(Math.abs(net)) : "Settled"}</em></p></div>
              </li>
            );
          })}
        </ul>
      </section>
    </header>
  );
}

interface SettleProps {
  group: Group;
  claims: Claim[];
  /** Total of the expenses that someone says are wrong. */
  disputed: number;
  right: (from: string, to: string) => Right;
  query: string;
  onAnswer: (c: Claim, yes: boolean) => void;
  onCancel: (p: Payment) => void;
  onPick: (q: string) => void;
  onShare: () => void;
  onUpi: (d: UpiDraft) => void;
  onPay: (d: PaymentDraft) => void;
  onMessage: (text: string) => void;
}

function Settle({ group, claims, disputed, right, query, onAnswer, onCancel, onPick, onShare, onUpi, onPay, onMessage }: SettleProps) {
  const transfers = settle(balancesOf(group));
  const name = nameIn(group);
  const text = summaryText(group);
  const list = useFlip<HTMLUListElement>(group.id);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); onMessage("Summary copied"); }
    catch { onMessage("Copying is blocked here. Use WhatsApp instead."); }
  };
  return (
    <aside>
      <section className="slip">
        <h2>Settle up</h2>
        {disputed > 0 && <p className="flag">{formatMoney(disputed)} of the expenses here has an objection. Sort that out before you pay.</p>}
        {claims.filter((c) => c.payment.to === group.me && !c.denied).map((c) => (
          <div key={c.payment.id} className="claim">
            <p>{c.payment.from === c.payment.to || c.by === name(c.payment.from) ? <><b>{c.by}</b> says they paid you</> : <><b>{c.by}</b> says <b>{name(c.payment.from)}</b> paid you</>} <strong>{formatMoney(c.payment.amount)}</strong></p>
            {c.payment.ref && <small>UPI no. {c.payment.ref}</small>}
            <small>Check your bank first. The balance changes only if you say yes.</small>
            <div><button className="yes" onClick={() => onAnswer(c, true)}>Yes, received</button><button onClick={() => onAnswer(c, false)}>Not received</button></div>
          </div>
        ))}
        {claims.filter((c) => c.mine && c.denied).map((c) => (
          <div key={c.payment.id} className="claim">
            <p><b>{name(c.payment.to)}</b> says your <strong>{formatMoney(c.payment.amount)}</strong> has not arrived.</p>
            <small>Check your UPI app, or talk to them.</small>
            <div><button onClick={() => onCancel(c.payment)}>OK, remove it</button></div>
          </div>
        ))}
        {transfers.length ? (
          <ul className="transfers" ref={list}>
            {transfers.map((t) => (
              <li key={t.from + t.to} data-flip={t.from + t.to}>
                <p><Avatar members={group.members} id={t.from} /><span>{name(t.from)}</span><svg viewBox="0 0 40 12" role="img" aria-label="pays"><path d="M1 6h37M33 1l5 5-5 5" /><circle className="coin" cx="3" cy="6" r="3.5" /></svg><Avatar members={group.members} id={t.to} /><span>{name(t.to)}</span></p>
                <b>{formatMoney(t.amount)}</b>
                {(() => {
                  const may = right(t.from, t.to);
                  const sent = claims.find((c) => c.mine && !c.denied && c.payment.from === t.from && c.payment.to === t.to);
                  if (!may) return <em className="wait">Only {name(t.to)} can confirm this</em>;
                  if (sent) return <em className="wait">Waiting for {name(t.to)} to confirm {formatMoney(sent.payment.amount)} <button onClick={() => onCancel(sent.payment)}>Cancel</button></em>;
                  return <>
                    <button className="upi-pay" aria-label={`UPI payment from ${name(t.from)} to ${name(t.to)}`}
                      onClick={() => onUpi({ from: t.from, to: t.to, amount: moneyInput(t.amount), upi: group.members.find((m) => m.id === t.to)?.upi ?? "" })}>
                      {t.from === group.me ? "Pay by UPI" : t.to === group.me ? "Get QR" : "UPI"}</button>
                    <button className="mark" onClick={() => onPay({ from: t.from, to: t.to, amount: moneyInput(t.amount), date: today() })}
                      aria-label={`Record payment from ${name(t.from)} to ${name(t.to)}`}>{may === "claim" ? "I have paid" : t.to === group.me ? "Received" : "Mark paid"}</button>
                  </>;
                })()}
              </li>
            ))}
          </ul>
        ) : group.expenses.length ? (
          <div className="settled"><strong aria-hidden="true">Paid in full</strong><p>All settled. Nobody owes anything.</p></div>
        ) : <p className="calm">Add an expense and the payments will show up here.</p>}
        <div className="share">
          {transfers.length ? <button onClick={onShare}>Send on WhatsApp</button>
            : <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">Send on WhatsApp</a>}
          <button onClick={copy}>Copy summary</button>
          <button onClick={() => onPay({ from: group.me, to: group.members.find((m) => m.id !== group.me)!.id, amount: "", date: today() })}>Other payment</button>
        </div>
      </section>
      {group.expenses.length > 0 && <Spending group={group} query={query} dayLabel={dateLabel} onPick={onPick} />}
    </aside>
  );
}

interface RecordsProps {
  group: Group;
  query: string;
  onQuery: (q: string) => void;
  /** False for records that a friend added. */
  canEdit: (id: string) => boolean;
  shared: boolean;
  objections: Record<string, Objection[]>;
  /** Null without an account. */
  history: Line[] | null;
  unread: number;
  onHistory: () => void;
  onOpen: (e: Expense) => void;
  onRemove: (id: string) => void;
  onRemovePayment: (id: string) => void;
}

function Records({ group, query, onQuery, canEdit, shared, objections, history, unread, onHistory, onOpen, onRemove, onRemovePayment }: RecordsProps) {
  const name = nameIn(group);
  const days = useMemo(() => {
    const find = nameIn(group);
    const q = query.trim().toLowerCase();
    const rows = [
      ...group.expenses.map((e) => ({ date: e.date, text: `${e.title} ${e.category} ${find(e.paidBy)} ${dateLabel(e.date)}`, expense: e, payment: null })),
      ...group.payments.map((p) => ({ date: p.date, text: `payment ${find(p.from)} ${find(p.to)} ${p.ref ?? ""} ${dateLabel(p.date)}`, expense: null, payment: p })),
    ].filter((r) => r.text.toLowerCase().includes(q)).reverse().sort((a, b) => b.date.localeCompare(a.date));
    const byDate = new Map<string, typeof rows>();
    for (const r of rows) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);
    return [...byDate];
  }, [group, query]);
  const list = useFlip<HTMLElement>(`${group.id}|${query}`, true);
  const any = group.expenses.length + group.payments.length > 0;
  return (
    <section className="records" ref={list}>
      <div className="records-head">
        <h2>Expenses</h2>
        {history && <button className="see-history" onClick={onHistory}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.500-5.800M4 4v4.500h4.500M12 8v4.500l3 2" /></svg>History{unread > 0 && <em>{unread} new</em>}</button>}
        {any && <input id="search" type="search" aria-label="Search expenses" placeholder="Search by name, person or category" value={query} onChange={(e) => onQuery(e.target.value)} />}
      </div>
      {any && <p className="swipe-hint">{shared ? "Tap an expense to open it. You can change or delete the ones you added." : "Swipe a row left to delete it, or tap an expense to edit it."}</p>}
      {!any && <p className="calm">No expenses yet. Add the first one and choose who shares it.</p>}
      {any && !days.length && <p className="calm">Nothing matches “{query}”.</p>}
      {days.map(([date, rows], i) => (
        <div key={`${group.id}-${date}`} className="day" style={{ animationDelay: `${Math.min(i, 8) * 70}ms` }}>
          <h3 data-flip={date} aria-label={dateLabel(date)}>
            <b aria-hidden="true">{Number(date.slice(8))}</b><span aria-hidden="true">{dayParts(date)}</span>
          </h3>
          <ul>
            {rows.map(({ expense: e, payment: p }) => e ? (
              <SwipeRow key={e.id} id={e.id} locked={!canEdit(e.id)} onDelete={() => onRemove(e.id)}>
                <button className="row" onClick={() => onOpen(e)}>
                  <CategoryIcon name={e.category} />
                  <span><b>{e.title}</b><small><Avatar members={group.members} id={e.paidBy} />{name(e.paidBy)} paid, {e.bill ? `${e.bill.items.length} item${e.bill.items.length === 1 ? "" : "s"}, ` : ""}split {Object.keys(e.split).length === 1 ? `to ${name(Object.keys(e.split)[0]!)}` : `${Object.keys(e.split).length} ways`}{history?.some((h) => h.kind === "edit" && h.id === e.id) && ", edited"}</small><ObjectionTag list={objections[e.id] ?? []} /></span>
                  <span><b>{formatMoney(e.amount)}</b><small>{sharesOf(e)[group.me] ? `${name(group.me) === "You" ? "Your" : `${name(group.me)}'s`} share ${formatMoney(sharesOf(e)[group.me]!)}` : "Not in this one"}</small></span>
                </button>
              </SwipeRow>
            ) : p && (
              <SwipeRow key={p.id} id={p.id} locked={!canEdit(p.id)} onDelete={() => onRemovePayment(p.id)}><div className="row paid">
                <svg className="cat" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                <span><b>{name(p.from)} paid {name(p.to)}</b><small>{p.ref ? `UPI no. ${p.ref}` : "Payment"}</small></span>
                <span><b>{formatMoney(p.amount)}</b></span>
                {canEdit(p.id) && <button className="icon" aria-label={`Delete payment from ${name(p.from)} to ${name(p.to)}`} onClick={() => onRemovePayment(p.id)}><Cross /></button>}
              </div></SwipeRow>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
