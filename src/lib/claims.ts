import type { Claim } from "./cloud";
import type { Payment } from "./types";

interface Access { people: Record<string, string>; uids: string[]; owner: string; by: Map<string, string>; me: string }

/**
 * Decides which payments count. Only the person who got the money can say so. The group's owner speaks for
 * people who have no account. Every phone applies this itself, and the security rules guarantee who wrote
 * each record, so nobody can settle a debt by marking it paid from a changed app.
 */
export function sortPayments(all: Payment[], { people, uids, owner, by, me }: Access, name: (member: string) => string | undefined) {
  const claimed = new Set(uids.map((u) => people[u]));
  const trusted = (p: Payment) => {
    const author = by.get(p.id)!;
    return people[author] === p.to || author === owner || (!uids.includes(author) && !claimed.has(p.to));
  };
  const answers = all.filter(trusted);
  const counted = answers.filter((p) => !p.denied);
  const settled = new Set(counted.map((p) => p.claim));
  const denied = new Set(answers.filter((p) => p.denied).map((p) => p.claim));
  const claims: Claim[] = all.filter((p) => !trusted(p) && !p.denied && !settled.has(p.id)).map((payment) => {
    const author = by.get(payment.id)!;
    return { payment, by: name(people[author] ?? "") ?? "Someone", mine: author === me, denied: denied.has(payment.id) };
  });
  return { counted, claims };
}

/** record: it counts at once. claim: the receiver has to confirm. null: not this person's business. */
export type Right = "record" | "claim" | null;

export function rightTo(from: string, to: string, me: string, owner: boolean, taken: string[]): Right {
  if (to === me || (owner && !taken.includes(to))) return "record";
  return from === me ? "claim" : null;
}
