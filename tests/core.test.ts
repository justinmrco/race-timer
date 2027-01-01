import { describe, expect, it } from 'vitest';
import { average, format, needed, remark, value, type Solve } from '../src/stats';
import { applyScramble, cubeSvg, VIEWS } from '../src/cube';
import { inspectionPenalty, Timer } from '../src/timer';

const solve = (cs: number, pen: Solve['pen'] = '', id = 1): Solve => ({ id, session: 1, at: id, cs, pen, scramble: '' });

describe('stats', () => {
  it('formats', () => {
    expect([format(1431), format(905), format(6005), format(Infinity), format(null)]).toEqual(['14.31', '9.05', '1:00.05', 'DNF', '–']);
  });
  it('applies penalties', () => expect([value(solve(1000, '+2')), value(solve(1000, 'DNF'))]).toEqual([1200, Infinity]));
  it('trims averages and handles DNF', () => {
    expect(average([1000, 1100, 1200, 1300, 9000], 5)).toBe(1200);
    expect(average([1000, 1100, 1200, 1300, Infinity], 5)).toBe(1200);
    expect(average([1000, 1100, 1200, Infinity, Infinity], 5)).toBe(Infinity);
    expect(average([1, 2], 5)).toBe(null);
    expect(average(Array.from({ length: 100 }, (_, i) => i + 1), 100)).toBe(51);
  });
  it('needed is exactly the slowest solve that beats the best average', () => {
    let checked = 0;
    for (let k = 0; k < 300; k++) {
      const v = Array.from({ length: 5 + (k % 9) }, (_, i) => (((k * 31 + i * 17) % 23) === 0 ? Infinity : 1000 + ((k * 7919 + i * 104729) % 700)));
      const best = Math.min(...v.slice(4).map((_, i) => average(v, 5, i + 5)!));
      const beats = (x: number) => average([...v, x], 5)! < best;
      const text = needed(v);
      if (text === 'Any time') expect(beats(1e6)).toBe(true);
      else if (text === 'Not this solve') expect(beats(1)).toBe(false);
      else if (text === 'Anything but DNF') expect([beats(1e6), beats(Infinity)]).toEqual([true, false]);
      else { const x = Math.round(parseFloat(text) * 100); expect([beats(x), beats(x + 1)]).toEqual([true, false]); checked++; }
    }
    expect(checked).toBeGreaterThan(20);
  });
  it('remarks', () => {
    const s = [solve(1500), solve(1400), solve(1600)];
    expect(remark(s[1], s)).toMatch(/Fastest/);
    expect(remark(s[2], s)).toBe('1.00 over your average.');
  });
});

describe('cube', () => {
  it('turns the right way', () => {
    expect(applyScramble('R').F).toBe('FFDFFDFFD');
    expect(applyScramble('U').F).toBe('RRRFFFFFF');
    expect(applyScramble('F').U).toBe('UUUUUULLL');
    expect(applyScramble("R'").F).toBe('FFUFFUFFU');
  });
  it('returns to solved after six sexy moves', () => expect(applyScramble("R U R' U' ".repeat(6))).toEqual(applyScramble('')));
  it('makes a checkerboard', () => expect(applyScramble('U2 D2 F2 B2 L2 R2').U).toBe('UDUDUDUDU'));
});

describe('timer', () => {
  const run = (f: (t: Timer) => void) => { const out: unknown[] = []; const t = new Timer((cs, pen) => out.push([cs, pen])); f(t); return { t, out }; };
  it('hold, release, stop', () => expect(run((t) => { t.down(0); t.up(400); t.down(14719); }).out).toEqual([[1431, '']]));
  it('a tap starts inspection, late starts are penalised', () => {
    expect(run((t) => { t.down(0); t.up(100); t.down(15500); t.up(16000); t.down(26000); }).out).toEqual([[1000, '+2']]);
    expect([14999, 15001, 17001].map(inspectionPenalty)).toEqual(['', '+2', 'DNF']);
  });
  it('the stopping press does not start anything', () => {
    const { t } = run((t) => { t.down(0); t.up(400); t.down(2000); t.down(2100); t.up(5000); });
    expect([t.phase, t.held]).toEqual(['idle', false]);
  });
});

describe('cube picture', () => {
  it('shows six different faces across both views, 27 stickers each', () => {
    expect(new Set([...VIEWS.front, ...VIEWS.back]).size).toBe(6);
    for (const v of ['front', 'back'] as const) expect(cubeSvg("R U F'", v).match(/<polygon/g)).toHaveLength(30);
  });
});
