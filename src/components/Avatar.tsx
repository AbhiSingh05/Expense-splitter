import type { Member } from "../lib/types";

const COLOURS = [
  ["#ffb71b", "#2b0b11"], ["#2f4b9b", "#fff"], ["#2f7d4f", "#fff"], ["#c42a62", "#fff"],
  ["#0f6f78", "#fff"], ["#ff8a3c", "#2b0b11"], ["#6b3fa0", "#fff"], ["#7a4a2b", "#fff"],
] as const;

export const colourOf = (members: Member[], id: string) =>
  COLOURS[Math.max(0, members.findIndex((m) => m.id === id)) % COLOURS.length]!;

export function Avatar({ members, id }: { members: Member[]; id: string }) {
  const [background, color] = colourOf(members, id);
  const name = members.find((m) => m.id === id)?.name ?? "?";
  return <span className="avatar" aria-hidden="true" style={{ background, color }}>{/^Person (\d+)$/.exec(name)?.[1] ?? [...name][0]?.toUpperCase()}</span>;
}
