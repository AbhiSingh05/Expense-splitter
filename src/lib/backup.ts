import { newId, today } from "./draft";
import { parseState, sampleState } from "./store";
import type { Group, State } from "./types";

const MAX_BYTES = 5_000_000;
const MARK_KEY = "hisaab.backup";

export interface Backup { savedAt: string; groups: Group[] }

export const backupName = (now = new Date()) => `hisaab-backup-${today(now)}.json`;

/** Version 2 has item bills. Files without them stay at 1, so older copies of the app can read them. */
export const makeBackup = (state: State, now = new Date()) =>
  JSON.stringify({ app: "hisaab", version: state.groups.some((g) => g.expenses.some((e) => e.mode === "items")) ? 2 : 1, savedAt: now.toISOString(), groups: state.groups }, null, 1);

export type ReadResult = { ok: true; backup: Backup } | { ok: false; error: string };

/** Checks everything before any of it is used, so a wrong or broken file changes nothing. */
export function readBackup(text: string): ReadResult {
  let file: { app?: unknown; version?: unknown; savedAt?: unknown; groups?: unknown };
  try { file = JSON.parse(text); } catch { return { ok: false, error: "This file cannot be read. Choose the .json file that Hisaab saved." }; }
  if (file?.app !== "hisaab") return { ok: false, error: "This is not a Hisaab backup." };
  if (file.version !== 1 && file.version !== 2) return { ok: false, error: "This backup is from a newer version of Hisaab. Update the app first." };
  const state = parseState(JSON.stringify({ groups: file.groups, active: "" }));
  if (!state || new Set(state.groups.map((g) => g.id)).size < state.groups.length) return { ok: false, error: "This backup is damaged, so nothing was changed." };
  if (!state.groups.length) return { ok: false, error: "This backup has no groups in it." };
  return { ok: true, backup: { savedAt: typeof file.savedAt === "string" ? file.savedAt : "", groups: state.groups } };
}

export async function readBackupFile(file: File): Promise<ReadResult> {
  if (file.size > MAX_BYTES) return { ok: false, error: "This file is too large to be a Hisaab backup." };
  try { return readBackup(await file.text()); } catch { return { ok: false, error: "This file could not be opened. Try choosing it again." }; }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Adds the groups from a backup without touching the ones already here. An identical group
 * is skipped. If both sides changed the same group, the backup comes in as a separate copy.
 */
export function mergeBackup(state: State, backup: Backup): { state: State; added: number } {
  const fresh = backup.groups.flatMap((g) => {
    const mine = state.groups.find((x) => x.id === g.id);
    if (!mine) return [g];
    return same(mine, g) ? [] : [{ ...g, id: newId(), name: `${g.name} (backup)` }];
  });
  return { state: { groups: [...state.groups, ...fresh], active: fresh[0]?.id ?? state.active }, added: fresh.length };
}

export const replaceWith = (backup: Backup): State => ({ groups: backup.groups, active: backup.groups[0]!.id });

/** A sample group that nobody has changed. Its dates depend on the day it was made, so they do not count. */
export function isSample(group: Group): boolean {
  const shape = (g: Group) => ({
    ...g, expenses: g.expenses.map((e) => ({ ...e, date: "" })), payments: g.payments.map((p) => ({ ...p, date: "" })),
  });
  return sampleState().groups.some((g) => same(shape(g), shape(group)));
}

/** Shown with a "Sample" label: one of ours, until someone gives it their own name. */
export const isDemo = (group: Group) => sampleState().groups.some((g) => g.id === group.id && g.name === group.name);

/** True on a new phone, where the only thing to lose is the sample data. */
export const isUntouched = (state: State) => state.groups.every(isSample);

/** Short fingerprint, to tell whether anything changed since the last backup. */
export function fingerprint(state: State): string {
  let h = 5381;
  for (const c of JSON.stringify(state.groups)) h = (Math.imul(h, 33) ^ c.codePointAt(0)!) >>> 0;
  return h.toString(36);
}

export interface Mark { at: string; print: string }

export function loadMark(): Mark | null {
  try {
    const mark = JSON.parse(localStorage.getItem(MARK_KEY) ?? "") as Mark;
    return typeof mark.at === "string" && typeof mark.print === "string" ? mark : null;
  } catch { return null; }
}

export function saveMark(mark: Mark) {
  try { localStorage.setItem(MARK_KEY, JSON.stringify(mark)); } catch { /* storage is blocked */ }
}

export function saveFile(filename: string, data: string) {
  const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
