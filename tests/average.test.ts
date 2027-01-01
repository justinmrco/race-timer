import { describe, expect, it } from 'vitest';
import { asText, group } from '../src/averageView';
import { average, bestAverage, value, type Penalty, type Solve } from '../src/stats';
const list = (...v: (number | [number, Penalty])[]): Solve[] => v.map((x, i) => ({ id: i + 1, session: 1, at: i, cs: Array.isArray(x) ? x[0] : x, pen: Array.isArray(x) ? x[1] : '', scramble: 'R U' }));
const out = (s: Solve[], n: number, w: 'latest' | 'best') => { const g = group(s, n, w)!; return g.solves.filter((x) => g.dropped.has(x)).map((x) => x.id); };

describe('solves behind an average', () => {
  it('needs enough solves', () => expect(group(list(1, 2, 3, 4), 5, 'latest')).toBe(null));
  it('leaves out one fastest and one slowest, even when times tie', () => {
    expect(out(list(1500, 1400, 1600, 1550, 1450), 5, 'latest')).toEqual([2, 3]);
    expect(out(list(1500, 1500, 1500, 1500, 1500), 5, 'latest')).toHaveLength(2);
  });
  it('counts a DNF as the slowest, and two make the average a DNF', () => {
    const one = list(1500, [900, 'DNF'], 1600, 1550, 1450);
    expect([out(one, 5, 'latest'), group(one, 5, 'latest')!.avg]).toEqual([[2, 5], 1550]);
    expect(group(list(1500, [900, 'DNF'], [900, 'DNF'], 1550, 1450), 5, 'latest')!.avg).toBe(Infinity);
  });
  it('matches the numbers on the main screen for every size', () => {
    const many = list(...Array.from({ length: 240 }, (_, i): number | [number, Penalty] => (i % 41 === 7 ? [1500, 'DNF'] : 1300 + ((i * 7919) % 500)))), v = many.map(value);
    for (const n of [5, 12, 100]) {
      expect(group(many, n, 'latest')!.avg).toBe(average(v, n));
      const b = group(many, n, 'best')!;
      expect(b.avg).toBe(bestAverage(v, n));
      expect(average(v, n, b.start + n)).toBe(b.avg);
      for (const g of [b, group(many, n, 'latest')!]) { const kept = g.solves.filter((s) => !g.dropped.has(s)).map(value); expect(Math.round(kept.reduce((a, x) => a + x, 0) / kept.length)).toBe(g.avg); }
    }
    expect(group(many, 100, 'latest')!.dropped.size).toBe(10);
  });
  it('writes the list with brackets', () => expect(asText(group(list(1500, 1400, [1400, '+2'], 1550, 1450), 5, 'latest')!)).toBe('Average of 5: 15.00\n\n1. 15.00  R U\n2. (14.00)  R U\n3. (16.00+)  R U\n4. 15.50  R U\n5. 14.50  R U'));
});
