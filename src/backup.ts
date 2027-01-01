import type { Solve } from './stats';

export const toBackup = (solves: Solve[]) =>
  JSON.stringify({ app: 'race-timer', version: 1, solves: solves.map(({ id: _, ...s }) => s) });

/** Checks a backup and returns only the solves that are not here yet. */
export function readBackup(text: string, have: Solve[]): Omit<Solve, 'id'>[] {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('That file is not a timer backup'); }
  if (data?.app !== 'race-timer' || !Array.isArray(data.solves)) throw new Error('That file is not a timer backup');
  const key = (s: { at: number; cs: number }) => `${s.at}/${s.cs}`;
  const seen = new Set(have.map(key));
  return data.solves.map((s: Solve) => {
    if (!s || ![s.at, s.cs, s.session].every(Number.isInteger) || s.cs <= 0 || Math.abs(s.at) > 8.64e15 || !['', '+2', 'DNF'].includes(s.pen) || typeof s.scramble !== 'string') throw new Error('This backup is damaged');
    return { session: s.session, at: s.at, cs: s.cs, pen: s.pen, scramble: s.scramble };
  }).filter((s: Solve) => !seen.has(key(s)) && seen.add(key(s)));
}
