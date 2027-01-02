import type { Expense, Group, Member, Payment } from "./types";

type Meta = Pick<Group, "name" | "me" | "members">;

/**
 * One edit to one thing. Undo and sync both work with these instead of whole copies of the data,
 * so neither can wipe out something a friend added in the meantime.
 */
export type Change =
  | { kind: "group"; group: string; index: number; before: Meta | null; after: Meta | null }
  | { kind: "expense"; group: string; id: string; index: number; before: Expense | null; after: Expense | null }
  | { kind: "payment"; group: string; id: string; index: number; before: Payment | null; after: Payment | null };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const metaOf = ({ name, me, members }: Group): Meta => ({ name, me, members });

function diffRecords<T extends { id: string }>(a: T[], b: T[]) {
  const out: { id: string; index: number; before: T | null; after: T | null }[] = [];
  a.forEach((x, index) => { if (!b.some((y) => y.id === x.id)) out.push({ id: x.id, index, before: x, after: null }); });
  b.forEach((y, index) => {
    const x = a.find((z) => z.id === y.id) ?? null;
    if (!same(x, y)) out.push({ id: y.id, index, before: x, after: y });
  });
  return out;
}

const EMPTY = { expenses: [], payments: [] };

export function diff(a: Group[], b: Group[]): Change[] {
  const ids = [...new Set([...a, ...b].map((g) => g.id))];
  return ids.flatMap((group): Change[] => {
    const x = a.find((g) => g.id === group), y = b.find((g) => g.id === group);
    const before = x ? metaOf(x) : null, after = y ? metaOf(y) : null;
    return [
      ...(same(before, after) ? [] : [{ kind: "group" as const, group, index: (x ? a : b).findIndex((g) => g.id === group), before, after }]),
      ...diffRecords((x ?? EMPTY).expenses, (y ?? EMPTY).expenses).map((c) => ({ kind: "expense" as const, group, ...c })),
      ...diffRecords((x ?? EMPTY).payments, (y ?? EMPTY).payments).map((c) => ({ kind: "payment" as const, group, ...c })),
    ];
  });
}

/** Reversed as well, so that a group comes back before the records inside it. */
export const invert = (changes: Change[]): Change[] => {
  const back = changes.map((c) => ({ ...c, before: c.after, after: c.before }) as Change);
  return [...back.filter((c) => c.kind === "group"), ...back.filter((c) => c.kind !== "group")];
};

const put = <T extends { id: string }>(list: T[], id: string, index: number, item: T | null): T[] => {
  if (!item) return list.filter((x) => x.id !== id);
  if (list.some((x) => x.id === id)) return list.map((x) => (x.id === id ? item : x));
  return [...list.slice(0, index), item, ...list.slice(index)];
};

function mergeMeta(now: Group, before: Meta, after: Meta): Group {
  let members: Member[] = now.members.filter((m) => after.members.some((x) => x.id === m.id) || !before.members.some((x) => x.id === m.id));
  after.members.forEach((m, i) => { if (!same(m, before.members.find((x) => x.id === m.id))) members = put(members, m.id, i, m); });
  return { ...now, members, name: after.name === before.name ? now.name : after.name, me: after.me === before.me ? now.me : after.me };
}

export function apply(groups: Group[], changes: Change[]): Group[] {
  return changes.reduce((all, c) => {
    if (c.kind === "group") {
      if (!c.after) return all.filter((g) => g.id !== c.group);
      if (!all.some((g) => g.id === c.group)) return put(all, c.group, c.index, { id: c.group, ...c.after, expenses: [], payments: [] });
    }
    return all.map((g) => {
      if (g.id !== c.group) return g;
      if (c.kind === "expense") return { ...g, expenses: put(g.expenses, c.id, c.index, c.after) };
      if (c.kind === "payment") return { ...g, payments: put(g.payments, c.id, c.index, c.after) };
      return mergeMeta(g, c.before ?? c.after!, c.after!);
    });
  }, groups);
}
