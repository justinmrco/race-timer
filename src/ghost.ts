import { mean, remark, value, type Solve } from './stats';

// The ghost gives you a head start and draws level exactly at its time. The gap is the time you have left.
export type Ghost = 'average' | 'best' | 'off';
export interface Race { mode: Exclude<Ghost, 'off'>; target: number } // target in hundredths
const CATCH_UP = 0.5; // how much faster than your cube it moves

/** The time to beat, from the solves before this one. */
export function raceFor(mode: Ghost, session: Solve[], all: Solve[]): Race | null {
  if (mode === 'off') return null;
  if (mode === 'best') {
    const best = all.reduce((b, s) => Math.min(b, value(s)), Infinity);
    return Number.isFinite(best) ? { mode, target: best } : null;
  }
  // A fresh session has no average of its own yet, so your recent solves stand in.
  const avg = (session.length > 1 ? mean(session.map(value)) : null) ?? mean(all.slice(-50).map(value));
  return avg === null ? null : { mode, target: Math.round(avg) };
}

/** Where the ghost is, in hundredths along the track, when your cube is at `cs`. */
export const ghostAt = (cs: number, target: number) => Math.max(0, cs - (target - cs) * CATCH_UP);

export function raceResult(race: Race, s: Solve, session: Solve[]): string {
  const v = value(s), said = remark(s, session), d = Math.abs(v - race.target);
  if (v === Infinity) return said;
  const name = `your ${race.mode}`, by = (d / 100).toFixed(2);
  const result = d === 0 ? `Dead level with ${name}.` : v < race.target ? `You escaped ${name} by ${by}.` : `${name[0].toUpperCase() + name.slice(1)} caught you by ${by}.`;
  return said.endsWith('your average.') ? result : `${result} ${said}`;
}
