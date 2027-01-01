import { findCase } from './cases';
import { cleanNames } from './prefs';
import { goodSplits } from './splits';
import type { Solve } from './stats';

export const toBackup = (solves: Solve[], names: Record<string, string> = {}) =>
  JSON.stringify({ app: 'race-timer', version: 1, names, solves: solves.map(({ id: _, ...s }) => s) });

/** The session names in a backup that `readBackup` has accepted. */
export const readNames = (text: string) => cleanNames(JSON.parse(text).names);

/** Checks a backup and returns only the solves that are not here yet. */
export function readBackup(text: string, have: Solve[]): Omit<Solve, 'id'>[] {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('That file is not a timer backup'); }
  if (data?.app !== 'race-timer' || !Array.isArray(data.solves)) throw new Error('That file is not a timer backup');
  const key = (s: { at: number; cs: number }) => `${s.at}/${s.cs}`;
  const seen = new Set(have.map(key));
  return data.solves.map((s: Solve) => {
    if (!s || ![s.at, s.cs, s.session].every(Number.isInteger) || s.cs <= 0 || Math.abs(s.at) > 8.64e15 || !['', '+2', 'DNF'].includes(s.pen) || typeof s.scramble !== 'string') throw new Error('This backup is damaged');
    return { session: s.session, at: s.at, cs: s.cs, pen: s.pen, scramble: s.scramble, ...(goodSplits(s.splits, s.cs) ? { splits: s.splits } : {}), ...(findCase(s.drill) ? { drill: s.drill } : {}) };
  }).filter((s: Solve) => !seen.has(key(s)) && seen.add(key(s)));
}
