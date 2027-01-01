export type Penalty = '' | '+2' | 'DNF';
export interface Solve {
  id: number;
  session: number; // start time of the session, so ids from a backup never collide
  at: number;
  cs: number; // hundredths of a second, without penalty
  pen: Penalty;
  scramble: string;
  splits?: number[]; // when cross, F2L and OLL were done
  drill?: string; // the practised case, like 'PLL T'. These stay out of sessions
}

export const value = (s: Solve) => (s.pen === 'DNF' ? Infinity : s.cs + (s.pen === '+2' ? 200 : 0));

export function format(cs: number | null): string {
  if (cs === null) return '–';
  if (cs === Infinity) return 'DNF';
  cs = Math.round(cs);
  const m = Math.floor(cs / 6000);
  const s = ((cs % 6000) / 100).toFixed(2);
  return m ? `${m}:${s.padStart(5, '0')}` : s;
}

/** Reads a typed time into hundredths. 15.23 and 1523 both work; one or two digits are whole seconds. */
export function parseTime(text: string): number | null {
  const t = text.trim().replace(',', '.');
  let m = 0, s = 0, h = 0;
  if (/^\d{3,6}$/.test(t)) {
    h = Number(t.slice(-2));
    if (t.length < 5) s = Number(t.slice(0, -2)); else { s = Number(t.slice(-4, -2)); m = Number(t.slice(0, -4)); }
  } else {
    const p = /^(?:(\d{1,2}):)?(\d{0,3})(?:\.(\d{0,3}))?$/.exec(t);
    if (!p) return null;
    m = Number(p[1] ?? 0); s = Number(p[2]); h = Number((p[3] ?? '').padEnd(2, '0').slice(0, 2));
  }
  if (m && s > 59) return null;
  const cs = m * 6000 + s * 100 + h;
  return cs > 0 && cs < 360000 ? cs : null;
}

/** Trimmed average of the last n values: drops the best and worst 5% (at least one each). */
export function average(values: number[], n: number, end = values.length): number | null {
  if (end < n) return null;
  const cut = Math.ceil(n * 0.05);
  const kept = values.slice(end - n, end).sort((a, b) => (a === b ? 0 : a - b)).slice(cut, n - cut);
  return Math.round(kept.reduce((a, b) => a + b, 0) / kept.length);
}

export function mean(values: number[]): number | null {
  const ok = values.filter(Number.isFinite);
  return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
}

/** Best average of n anywhere in the list, looking only at solves before `end`. */
export function bestAverage(values: number[], n: number, end = values.length): number | null {
  let best: number | null = null;
  for (let i = n; i <= end; i++) { const a = average(values, n, i)!; if (best === null || a < best) best = a; }
  return best;
}

/** Slowest next solve that still beats the best average of 5. */
export function needed(values: number[]): string {
  if (values.length < 5) return `${5 - values.length} more ${values.length === 4 ? 'solve' : 'solves'}`;
  const best = bestAverage(values, 5)!;
  const last = values.slice(-4);
  const next = (x: number) => average([...last, x], 5)!;
  if (next(Infinity) < best) return 'Any time';
  if (next(1) >= best) return 'Not this solve';
  if (best === Infinity) return 'Anything but DNF';
  let lo = 1, hi = 3 * best + 2; // above this, a counting solve can never beat it
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (next(mid) < best) lo = mid; else hi = mid; }
  return `${format(lo)} or less`;
}

export function remark(s: Solve, session: Solve[]): string {
  const v = value(s);
  if (v === Infinity) return 'It happens. Next one.';
  const all = session.map(value);
  if (all.length === 1) return 'First one on the track.';
  const faster = all.filter((x) => x < v).length;
  if (faster === 0) return 'Fastest of this session!';
  const end = session.indexOf(s) + 1;
  for (const n of [12, 5]) {
    const now = average(all, n, end), before = bestAverage(all, n, end - 1);
    if (now !== null && before !== null && now < before) return `New best average of ${n}: ${format(now)}`;
  }
  if (faster === 1 && all.length > 4) return 'Second fastest this session.';
  if (faster === 2 && all.length > 6) return 'Third fastest this session.';
  const d = (v - mean(all)!) / 100;
  return Math.abs(d) < 0.1 ? 'Right on your average.' : `${Math.abs(d).toFixed(2)} ${d < 0 ? 'under' : 'over'} your average.`;
}
