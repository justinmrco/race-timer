import { describe, expect, it } from 'vitest';
import { ghostAt, raceFor, raceResult } from '../src/ghost';
import type { Penalty, Solve } from '../src/stats';
let id = 0;
const make = (cs: number, pen: Penalty = '', session = 1): Solve => ({ id: ++id, session, at: id, cs, pen, scramble: '' });

describe('ghost', () => {
  it('waits, trails, draws level exactly at its time, then leads', () => {
    expect([ghostAt(0, 1500), ghostAt(500, 1500)]).toEqual([0, 0]);
    expect(ghostAt(1000, 1500)).toBeLessThan(1000);
    expect(ghostAt(1500, 1500)).toBe(1500);
    expect(ghostAt(1700, 1500)).toBeGreaterThan(1700);
  });
  it('takes the session average, counting +2 and leaving DNFs out', () => {
    const list = [make(1400), make(1400, '+2'), make(900, 'DNF')];
    expect(raceFor('average', list, list)).toEqual({ mode: 'average', target: 1500 });
    expect(raceFor('best', list, list)).toEqual({ mode: 'best', target: 1400 });
  });
  it('uses recent solves in a fresh or all-DNF session', () => {
    const old = [make(1600), make(1800)], now = [make(1, 'DNF', 2), make(1, 'DNF', 2)];
    expect(raceFor('average', [], old)?.target).toBe(1700);
    expect(raceFor('average', now, [...old, ...now])?.target).toBe(1700);
  });
  it('has nobody to race without a finished solve, or when off', () => {
    expect([raceFor('average', [], []), raceFor('best', [], [make(5, 'DNF')]), raceFor('off', [], [make(5)])]).toEqual([null, null, null]);
  });
  it('tells you how the race went', () => {
    const race = { mode: 'average', target: 1500 } as const, others = [1300, 1350, 1400, 1700].map((c) => make(c));
    const say = (s: Solve) => raceResult(race, s, [...others, s]);
    expect(say(make(1450))).toBe('You escaped your average by 0.50.');
    expect(say(make(1450, '+2'))).toBe('Your average caught you by 1.50.');
    expect(say(make(1500))).toBe('Dead level with your average.');
    expect(say(make(1200))).toBe('You escaped your average by 3.00. Fastest of this session!');
    expect(say(make(1200, 'DNF'))).toBe('It happens. Next one.');
  });
});
