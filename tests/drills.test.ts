import { Alg } from 'cubing/alg';
import { cube3x3x3 } from 'cubing/puzzles';
import { describe, expect, it } from 'vitest';
import { readBackup, readNames, toBackup } from '../src/backup';
import { CASES, casesOf, findCase } from '../src/cases';
import { applyScramble } from '../src/cube';
import { DrillDeck, drillScramble, pickCase, score } from '../src/drills';
import { goodSplits, stages, standout, stageTimes } from '../src/splits';
import type { Penalty, Solve } from '../src/stats';
import { Timer } from '../src/timer';
let id = 0;
const make = (cs: number, more: Partial<Solve> = {}): Solve => ({ id: ++id, session: 1, at: id, cs, pen: '' as Penalty, scramble: 'R U', ...more });
const lower = (s: string) => { const f = applyScramble(s); return f.D === 'DDDDDDDDD' && 'FRBL'.split('').every((x) => f[x].slice(3) === x.repeat(6)); };

describe('practice', () => {
  it('has every case once', () => expect([casesOf('PLL').length, casesOf('OLL').length, new Set(CASES.map((c) => c.name)).size]).toEqual([21, 57, 78]));
  it('scrambles really hold the case, with only the last layer unsolved', async () => {
    const k = await cube3x3x3.kpuzzle(), turns = ['', 'U', 'U2', "U'"];
    for (const name of ['PLL T', 'PLL H', 'PLL Gc', 'PLL V', 'OLL 2', 'OLL 21', 'OLL 33', 'OLL 57']) {
      const c = findCase(name)!, s = await drillScramble(c);
      expect(s).toMatch(/^([UDLRFB][2']?( |$))+$/);
      expect(lower(s)).toBe(true);
      const top = applyScramble(s).U === 'UUUUUUUUU';
      expect(top).toBe(name[0] === 'P');
      // Some turn of the top, then the algorithm, finishes the case. Undo the setup instead of the algorithm: face turns only.
      const fixed = turns.some((u) => { const p = k.defaultPattern().applyAlg(s).applyAlg(u).applyAlg(new Alg(c.setup).invert()); const { EDGES: e, CORNERS: o } = p.patternData;
        return name[0] === 'O' ? [...e.orientation, ...o.orientation].every((x) => !x) : turns.some((v) => p.applyAlg(v).experimentalIsSolved({ ignorePuzzleOrientation: false, ignoreCenterOrientation: true })); });
      expect(fixed, name).toBe(true);
    }
  }, 30000);
  it('favours slow cases, skips the last one and copes with a single pick', () => {
    const list = casesOf('PLL').slice(0, 3), [a, b, c] = list.map((x) => x.name);
    const drills = [make(100, { drill: a }), make(400, { drill: b }), make(100, { drill: c })], seen: Record<string, number> = {};
    for (let i = 0; i < 1000; i++) { const n = pickCase(list, drills, undefined, () => i / 1000).name; seen[n] = (seen[n] ?? 0) + 1; }
    expect(seen[b]).toBeGreaterThan(3 * seen[a]);
    for (let i = 0; i < 50; i++) expect(pickCase(list, drills, b, () => i / 50).name).not.toBe(b);
    expect(pickCase(list.slice(0, 1), drills, a).name).toBe(a);
    expect(score(b, [...drills, make(1, { drill: b, pen: 'DNF' })])).toEqual({ count: 2, avg: 400, best: 400 });
  });
  it('steps back and forward, and can repeat one', async () => {
    const d = new DrillDeck('PLL', casesOf('PLL'), () => []);
    await d.fill(() => {}, () => {});
    const first = [d.current(), d.drill()]; d.next(); expect(d.drill()).not.toBe(first[1]);
    d.previous(); expect([d.current(), d.drill()]).toEqual(first);
    d.retry("R U'", 'PLL T'); expect(d.drill()).toBe('PLL T');
  }, 30000);
});

describe('splits', () => {
  const run = (taps: number[], stopAt: [number, boolean?], n = 3) => { let got: unknown; const t = new Timer((cs, _, s) => { got = [cs, s]; }); t.taps = n; t.down(0); t.up(1000); for (const x of taps) { t.down(1000 + x); t.up(1000 + x + 50); } if (stopAt) t.down(1000 + stopAt[0], stopAt[1]); return [got, t.phase]; };
  it('takes three marks, then stops', () => expect(run([2000, 9000, 11000], [14000])).toEqual([[1400, [200, 900, 1100]], 'idle']));
  it('ignores a bounce and lets Enter stop early', () => {
    expect(run([2000, 2100, 9000, 11000], [11100])[1]).toBe('run');
    expect(run([2000], [5000, true])).toEqual([[500, [200]], 'idle']);
  });
  it('changes nothing when off', () => expect(run([], [3000], 0)).toEqual([[300, []], 'idle']));
  it('reads only complete marks', () => {
    expect(stageTimes(make(1400, { splits: [200, 900, 1100] }))).toEqual([200, 700, 200, 300]);
    expect([[200], [200, 900, 1400], [300, 200, 900], 'x', [1.5, 2, 3]].map((s) => goodSplits(s, 1400))).toEqual([false, false, false, false, false]);
  });
  it('finds the stage with most to gain', () => {
    const list = [700, 720, 900, 1000, 1100].map((f) => make(600 + f, { splits: [200, 200 + f, 400 + f] })), { count, list: s } = stages([...list, make(1, { pen: 'DNF', splits: [1, 2, 3] })]);
    expect([count, s[1].avg, s[1].good, s[1].best, s[0].room]).toEqual([5, 884, 720, 700, 0]);
    expect(Math.round(s.reduce((a, x) => a + x.share, 0) * 1000)).toBe(1000);
    expect(standout(make(1900, { splits: [200, 1500, 1700] }), list)).toBe('F2L was 4.16 slower than usual.');
    expect(standout(make(1900, { splits: [200, 1500, 1700] }), list.slice(1))).toBe('');
  });
});

it('backups keep splits, cases and names, and drop damaged ones', () => {
  const s = make(1400, { splits: [200, 900, 1100] }), d = make(200, { drill: 'PLL T' }), text = toBackup([s, d], { 1: 'Slow', x: 'no' });
  expect(readBackup(text, []).map(({ splits, drill }) => [splits, drill])).toEqual([[[200, 900, 1100], undefined], [undefined, 'PLL T']]);
  expect(readNames(text)).toEqual({ 1: 'Slow' });
  expect(readBackup(toBackup([make(100, { splits: [5] }), make(90, { drill: 'PLL <b>' })]), []).every((x) => !('splits' in x) && !('drill' in x))).toBe(true);
  expect(readNames('{"names":{"5":"  ","6":7}}')).toEqual({});
});
