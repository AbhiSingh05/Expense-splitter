import { describe, expect, it } from "vitest";
import { blankDraft, changeMode, draftFrom, readSplit, toExpense, today } from "./draft";
import { balancesOf, isUsed, settle, sharesOf } from "./ledger";
import { allocate, formatMoney, parseMoney } from "./money";
import { parseState, sampleState, summaryText, withDefaultNames } from "./store";

import { backupName, fingerprint, isUntouched, makeBackup, mergeBackup, readBackup } from "./backup";
import { billShares, blankBill, readBill, type BillDraft } from "./bill";
import { apply, diff, invert } from "./changes";
import { rightTo, sortPayments } from "./claims";
import { groupObjections, isObjection, objectionId, printOf } from "./objections";
import { entriesFor, readHistory } from "./history";
import { draftFromReceipt, offBy } from "./receipt";
import { asksOf, payers, shareText } from "./share";
import { findRef, isUpiId, upiLink } from "./upi";

const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const group = () => sampleState(new Date(2027, 0, 5)).groups[0]!;

describe("money", () => {
  it("reads typed amounts exactly", () => {
    expect(parseMoney("1,250.50")).toBe(125050);
    expect(parseMoney("₹ 0.07")).toBe(7);
    expect(parseMoney("19.99")).toBe(1999);
    for (const bad of ["", "-5", "1.234", "abc", "1e5", ".", "99999999999"]) expect(parseMoney(bad)).toBeNull();
  });
  it("uses Indian digit grouping", () => expect(formatMoney(12345600)).toBe("₹1,23,456"));
  it("never loses a paisa", () => {
    expect(allocate(10000, [1, 1, 1])).toEqual([3334, 3333, 3333]);
    for (let n = 1; n < 400; n++) {
      const weights = Array.from({ length: 1 + (n % 7) }, (_, i) => 1 + ((n * (i + 3)) % 11));
      expect(sum(allocate(n * 137, weights))).toBe(n * 137);
    }
  });
});

describe("ledger", () => {
  it("splits by shares", () =>
    expect(sharesOf({ amount: 40000, mode: "shares", split: { a: 1, b: 3 } })).toEqual({ a: 10000, b: 30000 }));
  it("keeps balances at zero in total", () => expect(sum(Object.values(balancesOf(group())))).toBe(0));
  it("settles every balance in at most n - 1 payments", () => {
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647);
    for (let round = 0; round < 300; round++) {
      const values = Array.from({ length: 1 + (random() % 8) }, () => (random() % 20001) - 10000);
      values.push(-sum(values));
      const net = Object.fromEntries(values.map((v, i) => [`m${i}`, v]));
      const transfers = settle(net);
      expect(transfers.length).toBeLessThan(values.length);
      for (const t of transfers) {
        expect(t.amount).toBeGreaterThan(0);
        net[t.from]! += t.amount;
        net[t.to]! -= t.amount;
      }
      expect(Object.values(net).every((v) => v === 0)).toBe(true);
    }
  });
  it("pairs equal and opposite balances", () =>
    expect(settle({ a: -500, b: -300, c: 300, d: 500 })).toHaveLength(2));
  it("protects people who have records", () => {
    expect(isUsed(group(), "p4")).toBe(true);
    expect(isUsed(group(), "nobody")).toBe(false);
  });
});

describe("expense form", () => {
  const g = group();
  const base = { ...blankDraft(g), title: "Lunch", amount: "100" };
  it("saves an equal split", () => {
    const r = toExpense(base, g.members);
    expect(r.ok && r.expense.amount).toBe(10000);
  });
  it("starts every split type in a valid state", () => {
    for (const mode of ["equal", "exact", "percent", "shares"] as const)
      expect(readSplit(changeMode({ ...base, amount: "100.01" }, mode, g.members), g.members).ok).toBe(true);
  });
  it("explains what is missing", () => {
    const exact = changeMode(base, "exact", g.members);
    const r = readSplit({ ...exact, amount: "120" }, g.members);
    expect(!r.ok && r.error).toBe("₹20 still to assign.");
    expect(toExpense({ ...base, title: " " }, g.members).ok).toBe(false);
    expect(readSplit({ ...base, on: {} }, g.members).ok).toBe(false);
  });
  it("opens a saved expense unchanged", () => {
    for (const e of g.expenses) {
      const r = toExpense(draftFrom(e, g.members), g.members);
      expect(r.ok && r.expense).toEqual(e);
    }
  });
  it("uses the local date", () => expect(today(new Date(2027, 0, 5, 0, 30))).toBe("2027-01-05"));
});

describe("upi", () => {
  it("checks the shape of an ID", () => {
    for (const good of ["asha@okaxis", "9000000000@upi", " a.b-c_d@ybl "]) expect(isUpiId(good)).toBe(true);
    for (const bad of ["", "asha", "@upi", "asha@", "a b@upi", "asha@example.com", "x@upi&am=1", "asha@@upi"]) expect(isUpiId(bad)).toBe(false);
  });
  it("writes an exact amount and safe text", () => {
    const url = new URL(upiLink({ name: "Asha & Co" }, "asha@okaxis", 227505, "Goa trip #1 & more"));
    expect(Object.fromEntries(url.searchParams)).toEqual({ pa: "asha@okaxis", pn: "Asha Co", am: "2275.05", cu: "INR", tn: "Goa trip 1 more" });
    expect(url.href).not.toContain("+");
  });
  it("finds the transaction number in a bank message", () => {
    expect(findRef("412345678901")).toBe("412345678901");
    expect(findRef("4123 4567 8901")).toBe("412345678901");
    expect(findRef("Rs.1.00 credited to A/c XX1234 on 01-01-27 by UPI ref No 412345678901. -Bank")).toBe("412345678901");
    for (const bad of ["", "12345", "4123456789012", "T2701011126"]) expect(findRef(bad)).toBeNull();
  });
  it("does not send a default or non-Latin name", () => {
    for (const name of ["You", "Person 2", "आशा"]) expect(upiLink({ name }, "asha@okaxis", 100, "हिसाब")).toBe("upi://pay?pa=asha@okaxis&pn=asha%40okaxis&am=1.00&cu=INR&tn=Hisaab");
  });
});

describe("item bills", () => {
  const g = group();
  const item = (name: string, amount: string, who: string[]) => ({ id: name, name, amount, who });
  const draft = (patch: Partial<BillDraft>): BillDraft => ({ ...blankBill(g.members), ...patch });
  const dinner = draft({
    items: [item("Biryani", "300", ["you"]), item("Naan", "200", ["you", "p2"]), item("", "", ["you"])],
    tax: { value: "5", percent: true }, tip: { value: "50", percent: false }, discount: { value: "10", percent: true },
  });
  const form = { ...blankDraft(g), title: "Dinner", mode: "items" as const, bill: dinner };
  it("shares tax, tip and discount by what each person had", () => {
    const r = readBill(dinner, g.members);
    // items 500, discount 50, tax 5% of 450 = 22.50, tip 50: total 522.50, shared 400 : 100
    expect(r.ok && r.bill).toMatchObject({ tax: 2250, tip: 5000, discount: 5000 });
    expect(r.ok && billShares(r.bill)).toEqual({ amount: 52250, split: { you: 41800, p2: 10450 } });
  });
  it("always adds up to the total", () => {
    let seed = 11;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 300; round++) {
      const items = Array.from({ length: 1 + random(9) }, () => ({ name: "x", amount: 1 + random(1e9), who: ["a", "b", "c", "d"].slice(random(4)) }));
      const r = billShares({ items, tax: random(1e8), tip: random(1e6), discount: random(items[0]!.amount) });
      expect(sum(Object.values(r.split))).toBe(r.amount);
    }
  });
  it("says what is missing", () => {
    const error = (patch: Partial<BillDraft>) => { const r = readBill(draft(patch), g.members); return r.ok ? "" : r.error; };
    expect(error({})).toBe("Add the first item and its price.");
    expect(error({ items: [item("Dal", "", ["you"])] })).toBe("Enter the price of Dal.");
    expect(error({ items: [item("Dal", "90", [])] })).toBe("Choose who had Dal.");
    expect(error({ items: [item("Dal", "90", ["you"])], discount: { value: "100", percent: true } })).toContain("discount");
    expect(error({ items: [item("Dal", "90", ["you"])], tax: { value: "150", percent: true } })).toBe("Check the tax.");
  });
  it("saves, reopens and backs up unchanged", () => {
    const r = toExpense(form, g.members);
    if (!r.ok) throw new Error(r.error);
    const again = toExpense(draftFrom(r.expense, g.members), g.members);
    expect(again.ok && again.expense).toEqual(r.expense);
    const state = { active: g.id, groups: [{ ...g, expenses: [r.expense] }] };
    const back = readBackup(makeBackup(state));
    expect(back.ok && back.backup.groups).toEqual(state.groups);
    expect(JSON.parse(makeBackup(state)).version).toBe(2);
    expect(parseState(JSON.stringify(state).replace('"tip":5000', '"tip":6000'))).toBeNull();
  });
  it("keeps the total when switching to another split", () => {
    const d = changeMode(changeMode(form, "items", g.members), "equal", g.members);
    expect(d.amount).toBe("522.50");
  });
});

describe("backup", () => {
  const state = sampleState();
  const open = (text: string) => { const r = readBackup(text); if (!r.ok) throw new Error(r.error); return r.backup; };
  it("brings every group back exactly", () => expect(open(makeBackup(state)).groups).toEqual(state.groups));
  it("names the file by local date", () => expect(backupName(new Date(2027, 0, 5, 0, 30))).toBe("hisaab-backup-2027-01-05.json"));
  it("refuses files it cannot trust", () => {
    const change = (f: (x: any) => void) => { const x = JSON.parse(makeBackup(state)); f(x); return JSON.stringify(x); };
    for (const bad of ["", "null", "[]", "{}", change((x) => { x.version = 3; }), change((x) => { x.groups = []; }),
      change((x) => { x.groups[0].expenses[0].amount = -5; }), change((x) => { x.groups[0].members.pop(); }), change((x) => { x.groups.push(x.groups[0]); }),
      change((x) => { Object.assign(x.groups[0].expenses[0], { mode: "exact", split: { you: 1 } }); })]) expect(readBackup(bad).ok).toBe(false);
  });
  it("adds without changing what is here", () => {
    const backup = open(makeBackup(state));
    expect(mergeBackup(state, backup).added).toBe(0);
    const mine = structuredClone(state);
    mine.groups[0]!.name = "Goa 2027";
    const merged = mergeBackup(mine, backup);
    expect(merged.state.groups.map((g) => g.name)).toEqual(["Goa 2027", "Flat 302", "Goa weekend (backup)"]);
    expect(new Set(merged.state.groups.map((g) => g.id)).size).toBe(3);
    expect(merged.state.groups.slice(0, 2)).toEqual(mine.groups);
  });
  it("knows untouched samples and changes", () => {
    const mine = structuredClone(state);
    expect(isUntouched(sampleState(new Date(2020, 1, 1)))).toBe(true);
    mine.groups[0]!.expenses.pop();
    expect(isUntouched(mine)).toBe(false);
    expect(fingerprint(mine)).not.toBe(fingerprint(state));
  });
});

describe("sharing", () => {
  const members = [{ id: "a", name: "Asha", upi: "asha@okaxis" }, { id: "b", name: "Bina" }, { id: "c", name: "Chirag" }, { id: "d", name: "Dev" }];
  const g = { id: "g", name: "Chai", me: "a", members, payments: [], expenses: [
    { id: "e", title: "Chai", amount: 4500, paidBy: "a", date: "2027-01-01", category: "Food" as const, mode: "equal" as const, split: { a: 1, b: 1, c: 1, d: 1 } }] };
  it("uses one QR for people who owe the same", () => {
    const asks = asksOf(g);
    expect(asks).toHaveLength(1);
    expect(payers(asks[0]!)).toBe("Bina, Chirag and Dev pay Asha");
    expect(asks[0]!.link).toContain("am=11.25&");
    expect(shareText(g, asks)).toBe("Chai: ₹45 spent\nBina → Asha: ₹11.25\nChirag → Asha: ₹11.25\nDev → Asha: ₹11.25\n\nAsha UPI: asha@okaxis");
  });
  it("sends no QR or ID when none is saved", () => {
    const asks = asksOf({ ...g, members: members.map(({ id, name }) => ({ id, name })) });
    expect(asks[0]!.link).toBeNull();
    expect(shareText(g, asks)).not.toContain("UPI");
  });
});

describe("changes", () => {
  const before = sampleState().groups;
  const edited = () => {
    const now = structuredClone(before);
    now[0]!.expenses.splice(1, 1);
    now[0]!.expenses[0]!.title = "Villa";
    now[0]!.members[1]!.name = "Riya";
    now[1]!.payments.push({ id: "new", from: "you", to: "p2", amount: 500, date: "2027-01-01" });
    now.push({ ...structuredClone(now[1]!), id: "third" });
    return now;
  };
  it("finds every edit, and Undo puts everything back in order", () => {
    const now = edited(), changes = diff(before, now);
    expect(apply(before, changes)).toEqual(now);
    expect(apply(now, invert(changes))).toEqual(before);
    expect(diff(before, before)).toEqual([]);
  });
  it("brings back a deleted group with its records", () => {
    const gone = before.slice(1), changes = diff(before, gone);
    expect(apply(gone, changes)).toEqual(gone);
    expect(apply(gone, invert(changes))).toEqual(before);
  });
  it("Undo leaves a friend's new expense and new person alone", () => {
    const mine = structuredClone(before);
    mine[0]!.name = "Goa 2027";
    mine[0]!.expenses.pop();
    const changes = diff(before, mine);
    const theirs = structuredClone(mine);
    theirs[0]!.expenses.push({ ...theirs[0]!.expenses[0]!, id: "friend" });
    theirs[0]!.members.push({ id: "p9", name: "Dev" });
    const undone = apply(theirs, invert(changes))[0]!;
    expect(undone.name).toBe(before[0]!.name);
    expect(undone.expenses.map((e) => e.id)).toContain("friend");
    expect(undone.expenses).toHaveLength(before[0]!.expenses.length + 1);
    expect(undone.members.map((m) => m.id)).toContain("p9");
  });
});

describe("who may say money was paid", () => {
  const pay = (id: string, from: string, to: string, more = {}) => ({ id, from, to, amount: 100, date: "2027-01-01", ...more });
  const run = (by: Record<string, string>, all: ReturnType<typeof pay>[], uids = ["A", "S", "R"], me = "A") =>
    sortPayments(all, { people: { A: "abhi", S: "shiv", R: "ravi" }, uids, owner: "A", by: new Map(Object.entries(by)), me }, (m) => m);
  const ids = (x: { counted: { id: string }[]; claims: { payment: { id: string } }[] }) => [x.counted.map((p) => p.id), x.claims.map((c) => c.payment.id)];
  it("counts the receiver's word, and only that", () => {
    expect(ids(run({ p: "A" }, [pay("p", "shiv", "abhi")]))).toEqual([["p"], []]);
    expect(ids(run({ p: "S" }, [pay("p", "shiv", "abhi")]))).toEqual([[], ["p"]]);
    expect(ids(run({ p: "S" }, [pay("p", "ravi", "abhi")]))).toEqual([[], ["p"]]);
    expect(ids(run({ p: "S" }, [pay("p", "abhi", "ravi")]))).toEqual([[], ["p"]]);
  });
  it("lets the owner speak for someone without an account", () =>
    expect(ids(run({ p: "A" }, [pay("p", "shiv", "guest")]))).toEqual([["p"], []]));
  it("settles a claim once, on yes, and not on no", () => {
    const claim = pay("c", "shiv", "abhi");
    expect(ids(run({ c: "S", y: "A" }, [claim, pay("y", "shiv", "abhi", { claim: "c" })]))).toEqual([["y"], []]);
    const no = run({ c: "S", n: "A" }, [claim, pay("n", "shiv", "abhi", { claim: "c", denied: true })]);
    expect(ids(no)).toEqual([[], ["c"]]);
    expect(no.claims[0]!.denied).toBe(true);
    expect(ids(run({ c: "S", y: "S" }, [claim, pay("y", "shiv", "abhi", { claim: "c" })]))[0]).toEqual([]);
  });
  it("keeps what someone confirmed before leaving, but not what they claimed", () => {
    expect(ids(run({ p: "R" }, [pay("p", "shiv", "ravi")], ["A", "S"]))).toEqual([["p"], []]);
    expect(ids(run({ p: "R" }, [pay("p", "ravi", "abhi")], ["A", "S"]))).toEqual([[], ["p"]]);
  });
  it("offers each person the right button", () => {
    expect(rightTo("shiv", "abhi", "abhi", true, ["shiv"])).toBe("record");
    expect(rightTo("shiv", "abhi", "shiv", false, ["abhi"])).toBe("claim");
    expect(rightTo("ravi", "abhi", "shiv", false, ["abhi"])).toBeNull();
    expect(rightTo("shiv", "ravi", "abhi", true, ["shiv", "ravi"])).toBeNull();
  });
});

describe("objections", () => {
  const e = group().expenses[0]!;
  const said = (to: string, print = printOf(e)) => ({ id: objectionId(to), author: "S", objection: { to, reason: "I was not there", print } });
  it("shows who objected, and notices a later edit", () => {
    expect(groupObjections([said(e.id)], [e], "S", () => "Shivam")[e.id]).toEqual([{ by: "Shivam", mine: true, reason: "I was not there", changed: false }]);
    expect(groupObjections([said(e.id)], [{ ...e, amount: 5 }], "A", () => "Shivam")[e.id]![0]).toMatchObject({ mine: false, changed: true });
  });
  it("drops objections to deleted expenses", () => expect(groupObjections([said("gone")], [e], "S", () => "x")).toEqual({}));
  it("is never mistaken for an expense", () => {
    expect(isObjection(said(e.id))).toBe(true);
    expect(isObjection(e)).toBe(false);
  });
});

describe("history", () => {
  const before = group(), e = before.expenses[0]!;
  const lines = (edit: (g: typeof before) => void) => { const after = structuredClone(before); edit(after); return entriesFor(diff([before], [after]), before, after, 5); };
  it("says what changed in an expense, from and to", () => {
    const [line] = lines((g) => { Object.assign(g.expenses[0]!, { amount: 80000, paidBy: "p3" }); });
    expect(line).toMatchObject({ kind: "edit", id: e.id, about: e.title, was: [["Amount", formatMoney(e.amount), "₹800"], ["Paid by", "Person 2", "Person 3"]] });
  });
  it("notices a split that only moves shares around", () =>
    expect(lines((g) => { g.expenses[2]!.split = { ...g.expenses[2]!.split, you: 5 }; })[0]!.was).toEqual([["Split", "", "Shares changed"]]));
  it("covers adding, deleting, payments and people", () => {
    const all = lines((g) => { g.expenses.shift(); g.payments.pop(); g.members[1]!.upi = "x1@upi"; g.members.push({ id: "n", name: "Dev" }); });
    expect(all.map((l) => l.kind).sort()).toEqual(["delete", "group", "unpaid"]);
    expect(all.find((l) => l.kind === "group")!.was).toEqual([["UPI ID of Person 2", "", "x1@upi"], ["Person", "", "Dev"]]);
  });
  it("reads newest first and skips damaged lines", () => {
    const line = (at: number) => JSON.stringify({ at, kind: "add", about: "x" });
    const log = { A: { a: line(1), b: "{", c: JSON.stringify({ at: 3, kind: "hack" }) }, B: { d: line(2) } };
    expect(readHistory(log, "A", (u) => u).map((x) => [x.by, x.at, x.mine])).toEqual([["B", 2, false], ["A", 1, true]]);
  });
});

describe("reading a bill", () => {
  const g = group(), now = new Date(2027, 0, 5), blank = blankDraft(g);
  const read = (r: object) => draftFromReceipt({ readable: true, merchant: "Sagar Dhaba", items: [{ name: "Naan", quantity: 4, amount: 200 }, { name: "Dal", quantity: 1, amount: 180.5 }], tax: 19.03, total: 399.53, ...r }, blank, g.members, now);
  it("fills the form, ready to save", () => {
    const d = read({ date: "2027-01-03" })!;
    expect(d).toMatchObject({ title: "Sagar Dhaba", date: "2027-01-03", mode: "items", amount: "399.53" });
    expect(d.bill!.items.map((x) => [x.name, x.amount])).toEqual([["Naan × 4", "200"], ["Dal", "180.50"]]);
    expect(offBy(d.bill!, d.scanned!.total)).toBe(0);
    expect(toExpense(d, g.members).ok).toBe(true);
  });
  it("does not add tax that is already in the prices", () => expect(read({ total: 380.5 })!.amount).toBe("380.50"));
  it("takes rounding either way", () => {
    expect(read({ roundOff: 0.47, total: 400 })!.amount).toBe("400");
    expect(read({ roundOff: -0.53, total: 399 })!.amount).toBe("399");
  });
  it("reports a total that does not match", () => { const d = read({ total: 420 })!; expect(offBy(d.bill!, d.scanned!.total)).toBe(-2047); });
  it("survives nonsense", () => {
    for (const bad of [null, {}, { readable: false, items: [{ name: "x", amount: 5 }] }, { items: [] }, { items: [null, { name: "x", amount: "12" }, { amount: -4 }, { amount: 1e300 }] }]) expect(draftFromReceipt(bad, blank, g.members, now)).toBeNull();
    const odd = draftFromReceipt({ items: [{ name: "a".repeat(500), quantity: 1.5, amount: 10 }], merchant: 5, date: "2031-02-31", tax: "x" }, blank, g.members, now)!;
    expect(odd).toMatchObject({ title: "Bill", date: blank.date, amount: "10" });
    expect(odd.bill!.items[0]!.name.length).toBeLessThanOrEqual(60);
  });
  it("keeps what was already typed", () => expect(draftFromReceipt({ items: [{ amount: 5 }], merchant: "X" }, { ...blank, title: "Lunch" }, g.members, now)!.title).toBe("Lunch"));
});

describe("storage", () => {
  it("round-trips and rejects damaged data", () => {
    const state = sampleState();
    expect(parseState(JSON.stringify(state))).toEqual(state);
    for (const bad of [null, "", "{}", '{"groups":[{}]}', "[1"]) expect(parseState(bad)).toBeNull();
  });
  it("replaces old sample names, but never a name someone typed", () => {
    const old = sampleState();
    old.groups[0]!.members = [{ id: "you", name: "You" }, { id: "neha", name: "Neha" }, { id: "kabir", name: "Ravi" }];
    old.groups.push({ ...old.groups[0]!, id: "mine" });
    const names = withDefaultNames(old).groups.map((g) => g.members.map((m) => m.name));
    expect(names[0]).toEqual(["You", "Person 2", "Ravi"]);
    expect(names[2]).toEqual(["You", "Neha", "Ravi"]);
  });
  it("writes a summary", () => expect(summaryText(group())).toContain("Goa weekend: ₹26,040 spent"));
});
