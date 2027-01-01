import { cube3x3x3 } from 'cubing/puzzles';
import { experimentalSolve3x3x3IgnoringCenters as solve } from 'cubing/search';
import { casesOf, type Case, type CaseSet } from './cases';
import { value, type Solve } from './stats';

// Practice for one last-layer case at a time. Each scramble is solved back from a random position
// with that case, so it looks like any other scramble. Algorithms are proved by scripts/cases.mjs.
export interface Score { avg: number | null; count: number; best: number | null }
export function score(name: string, drills: Solve[]): Score {
  const list = drills.filter((s) => s.drill === name), ok = list.map(value).filter(Number.isFinite), last = ok.slice(-12);
  return { count: list.length, avg: last.length ? last.reduce((a, b) => a + b, 0) / last.length : null, best: ok.length ? Math.min(...ok) : null };
}

/** New and slow cases come up more often, and never the same one twice in a row. */
export function pickCase(pool: Case[], drills: Solve[], last: string | undefined, random = Math.random): Case {
  const open = pool.length > 1 ? pool.filter((c) => c.name !== last) : pool, scores = open.map((c) => score(c.name, drills).avg);
  const known = scores.filter((s) => s !== null), mean = known.reduce((a, b) => a + b, 0) / known.length;
  const weight = scores.map((s) => (s === null ? 2 : Math.min(4, Math.max(0.3, (s / mean) ** 2))));
  let at = random() * weight.reduce((a, b) => a + b, 0);
  return open[weight.findIndex((w) => (at -= w) < 0)] ?? open.at(-1)!;
}

const any = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const TURNS = ['', 'U', 'U2', "U'"];
export async function drillScramble(c: Case): Promise<string> {
  const solved = (await cube3x3x3.kpuzzle()).defaultPattern();
  const after = c.name.startsWith('OLL') ? any([...casesOf('PLL').map((p) => p.setup), '']) : ''; // what is left once an OLL is done
  const start = [any(TURNS), after, any(TURNS), c.setup, any(TURNS)].filter(Boolean).join(' ');
  return (await solve(solved.applyAlg(start))).invert().toString().replaceAll("2'", '2');
}

type Item = { scramble: string; drill: string };
export class DrillDeck {
  private queue: Item[] = [];
  private past: Item[] = [];
  private filling = false;
  constructor(readonly set: CaseSet, readonly pool: Case[], private drills: () => Solve[]) {}
  current() { return this.queue[0]?.scramble ?? ''; }
  drill() { return this.queue[0]?.drill; }
  canGoBack() { return this.past.length > 0; }
  next() { const used = this.queue.shift(); if (used) this.past = [...this.past, used].slice(-50); }
  previous() { const last = this.past.pop(); if (last) this.queue.unshift(last); }
  retry(scramble: string, drill = '') { if (scramble !== this.current()) this.queue.unshift({ scramble, drill }); }
  async fill(changed: () => void, failed: () => void) {
    if (this.filling) return;
    this.filling = true;
    try {
      while (this.queue.length < 3) {
        const c = pickCase(this.pool, this.drills(), (this.queue.at(-1) ?? this.past.at(-1))?.drill);
        this.queue.push({ scramble: await drillScramble(c), drill: c.name });
        if (this.queue.length === 1) changed();
      }
    } catch (e) { console.error(e); if (!this.queue.length) failed(); } finally { this.filling = false; }
  }
}
