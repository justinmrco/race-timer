import { average, format, mean, value, type Solve } from './stats';

export type View = 'solves' | 'sessions' | 'days';
/** One position along the chart: a single solve, a session or a day. */
export interface Point {
  label: string;
  at: number;
  count: number;
  avg: number | null; // solves: average of 12 up to here. Sessions and days: their average
  best: number | null; // solves: set only where a new best was made
  solve?: number; // solves only, Infinity for a DNF
  low?: number; // the middle half of the solves
  high?: number;
  session?: number; // sessions only: its id
}
const LIMIT = { solves: 200, sessions: 90, days: 90 };

export const dayKey = (t: number) => { const d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
const date = (t: number, long = false) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(long ? { year: 'numeric' } : {}) });

function quantile(sorted: number[], p: number) {
  const i = (sorted.length - 1) * p, lo = Math.floor(i);
  return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (i - lo);
}

/** `all` must be in the order the solves were made. */
export function points(all: Solve[], view: View, limit = LIMIT[view]): Point[] {
  if (view === 'solves') {
    const v = all.map(value), from = Math.max(0, v.length - limit);
    let best = Infinity;
    return v.map((x, i) => {
      const record = x < best;
      if (record) best = x;
      if (i < from) return null;
      const avg = average(v, 12, i + 1);
      return { label: `Solve ${i + 1}, ${date(all[i].at)}`, at: all[i].at, count: 1, solve: x, avg: avg === Infinity ? null : avg, best: record ? x : null };
    }).filter((p) => p !== null);
  }
  const groups = new Map<number, Solve[]>();
  for (const s of all) { const k = view === 'days' ? dayKey(s.at) : s.session; const g = groups.get(k); if (g) g.push(s); else groups.set(k, [s]); }
  const ordered = view === 'sessions' ? [...groups].sort((a, b) => a[0] - b[0]) : [...groups];
  return ordered.map(([, list], i) => {
    const ok = list.map(value).filter(Number.isFinite).sort((a, b) => a - b);
    return {
      label: view === 'days' ? date(list[0].at, true) : `Session ${i + 1}, ${date(list[0].at)}`,
      ...(view === 'sessions' ? { session: list[0].session } : {}), at: list[0].at, count: list.length, avg: mean(ok), best: ok[0] ?? null,
      ...(ok.length >= 4 ? { low: quantile(ok, 0.25), high: quantile(ok, 0.75) } : {}),
    };
  }).slice(-limit);
}

/** One sentence on whether the times are coming down. */
export function headline(all: Solve[], view: View): string {
  if (!all.length) return 'Your progress starts with your first solve';
  const compare = (now: number, then: number, since: string) => {
    const d = (then - now) / 100;
    return Math.abs(d) < 0.1 ? `Holding steady at ${format(now)}` : `${Math.abs(d).toFixed(2)} seconds ${d > 0 ? 'faster' : 'slower'} than ${since}`;
  };
  if (view === 'solves') {
    const count = all.length, shown = Math.min(count, LIMIT.solves);
    if (count < 24) return `${24 - count} more ${count === 23 ? 'solve' : 'solves'} until a trend shows`;
    const { now, then } = story(all, view, points(all, view)); // the same averages as the figures and the hill
    return then === null || now === null ? 'Too many DNFs to see a trend' : compare(now, then, count > shown ? `${shown} solves ago` : 'when you started');
  }
  // A day with two solves says little, so it takes five to count here.
  const solid = points(all, view).filter((p) => p.count >= 5 && p.avg !== null), word = view === 'days' ? 'day' : 'session';
  if (solid.length < 2) return `A trend needs two ${word}s with at least 5 solves`;
  return compare(solid.at(-1)!.avg!, solid[0].avg!, `on ${date(solid[0].at)}`);
}

/** Cubers count in round times: under 20, under 15, under 14. Slower solvers get bigger steps. */
const roundStep = (cs: number) => (cs > 12000 ? 3000 : cs > 6000 ? 1000 : cs > 3000 ? 500 : 100);

export interface Story {
  now: number | null; // latest average with enough solves behind it
  then: number | null; // the first one in view
  best: number | null; // fastest solve ever
  goal: number | null; // next round time to get under
  flags: { index: number; under: number }[]; // where the average first got under a round time
}
export function story(all: Solve[], view: View, shown: Point[]): Story {
  const counts = (p: Point) => p.avg !== null && (view === 'solves' || p.count >= 5);
  const solid = shown.filter(counts), some = solid.length ? solid : shown.filter((p) => p.avg !== null);
  const now = some.at(-1)?.avg ?? null, then = some.length > 1 ? some[0].avg : null;
  const fastest = all.reduce((b, s) => Math.min(b, value(s)), Infinity);
  let goal: number | null = null;
  if (now !== null) { const step = roundStep(now); goal = Math.ceil(now / step) * step - step || null; }

  // Look at the whole history, so "first" is really the first time.
  const every = points(all, view, Infinity), offset = every.length - shown.length, flags: Story['flags'] = [];
  let low = Infinity;
  every.forEach((p, i) => {
    if (!counts(p)) return;
    const avg = p.avg!, step = roundStep(avg), under = (Math.floor(avg / step) + 1) * step;
    if (low !== Infinity && under < low && i >= offset) flags.push({ index: i - offset, under });
    low = Math.min(low, under);
  });
  return { now, then, best: Number.isFinite(fastest) ? fastest : null, goal, flags };
}

/** Range and round grid steps in hundredths. A few very slow solves may fall outside. */
export function axis(list: Point[], goal: number | null = null): { min: number; max: number; ticks: number[] } {
  const v = [...list.flatMap((p) => [p.avg, p.best, p.solve]), goal].filter((x): x is number => x != null && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return { min: 0, max: 2000, ticks: [0, 500, 1000, 1500, 2000] };
  const must = Math.max(...list.map((p) => p.avg ?? 0));
  const top = Math.max(must, v.length > 20 ? quantile(v, 0.97) : v.at(-1)!), bottom = v[0];
  const step = [50, 100, 200, 500, 1000, 2000, 3000, 6000, 12000, 30000].find((s) => (top - bottom) / s <= 5) ?? 60000;
  const min = Math.max(0, Math.floor((bottom - step * 0.1) / step) * step), max = Math.ceil((top + step * 0.1) / step) * step;
  return { min, max, ticks: Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step) };
}
