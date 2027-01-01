import { describe, expect, it } from 'vitest';
import { axis, headline, points, story } from '../src/progress';
import type { Solve } from '../src/stats';

const day = (d: number, h = 12) => new Date(2027, 0, d, h).getTime();
const make = (cs: number, at: number, session = 1, pen: Solve['pen'] = ''): Solve => ({ id: at, session, at, cs, pen, scramble: '' });

describe('progress', () => {
  it('groups by local day, including just before and after midnight', () => {
    const p = points([make(1500, day(1, 0)), make(1700, day(1, 23)), make(1400, day(2, 0))], 'days');
    expect(p.map((x) => [x.count, x.avg, x.best])).toEqual([[2, 1600, 1500], [1, 1400, 1400]]);
  });
  it('groups by session and survives one with only DNFs', () => {
    const p = points([make(1500, day(1), 1), make(900, day(1, 13), 2, 'DNF')], 'sessions');
    expect(p.map((x) => x.avg)).toEqual([1500, null]);
    expect(Number.isFinite(axis(p).max)).toBe(true);
  });
  it('marks a best only when it is new, and counts bests before the shown range', () => {
    const list = [900, ...Array.from({ length: 250 }, () => 1500), 800].map((cs, i) => make(cs, day(1) + i));
    const p = points(list, 'solves');
    expect(p).toHaveLength(200);
    expect(p.filter((x) => x.best !== null).map((x) => x.best)).toEqual([800]);
  });
  it('says faster, slower, steady or not enough yet', () => {
    const run = (a: number, b: number) => headline([...Array(12).fill(a), ...Array(12).fill(b)].map((cs, i) => make(cs, day(1) + i)), 'solves');
    expect(run(1600, 1500)).toBe('1.00 seconds faster than when you started');
    expect(run(1500, 1600)).toMatch(/slower/);
    expect(run(1500, 1505)).toBe('Holding steady at 15.05');
    expect(headline([make(1500, 1)], 'solves')).toBe('23 more solves until a trend shows');
    expect(headline([make(1500, 1)], 'days')).toMatch(/two days/);
  });
  it('keeps every average inside the axis, even with one huge solve', () => {
    const list = Array.from({ length: 60 }, (_, i) => make(i === 30 ? 20000 : 1400 + (i % 7) * 40, day(1) + i)), p = points(list, 'solves'), a = axis(p);
    expect(a.max).toBeLessThan(5000);
    for (const x of p) if (x.avg !== null) expect(x.avg >= a.min && x.avg <= a.max).toBe(true);
  });
});

describe('story', () => {
  const days = (avgs: number[], n = 5) => avgs.flatMap((a, d) => Array.from({ length: n }, (_, i) => make(a, day(d + 1) + i * 1000)));
  it('sets the next round goal and flags each first crossing once', () => {
    const all = days([1650, 1590, 1620, 1480, 1510, 1370]), s = story(all, 'days', points(all, 'days'));
    expect([s.now, s.then, s.best, s.goal]).toEqual([1370, 1650, 1370, 1300]);
    expect(s.flags).toEqual([{ index: 1, under: 1600 }, { index: 3, under: 1500 }, { index: 5, under: 1400 }]);
  });
  it('a round average aims for the next one down', () => {
    const all = days([1400]);
    expect(story(all, 'days', points(all, 'days')).goal).toBe(1300);
  });
  it('does not celebrate a day with only two solves', () => {
    const all = [...days([1650]), make(1100, day(2)), make(1100, day(2, 13))];
    expect(story(all, 'days', points(all, 'days')).flags).toEqual([]);
  });
  it('remembers crossings made before the visible part', () => {
    const all = [1700, 1400, 1700, 1450].flatMap((a, k) => Array.from({ length: 120 }, (_, i) => make(a, day(1) + k * 1e6 + i)));
    const shown = points(all, 'solves');
    expect(shown).toHaveLength(200);
    expect(story(all, 'solves', shown).flags).toEqual([]);
  });
});
