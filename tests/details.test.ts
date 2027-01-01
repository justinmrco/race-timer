import { describe, expect, it, vi } from 'vitest';
vi.mock('cubing/scramble', () => ({ randomScrambleForEvent: async () => 'R U' }));
vi.mock('cubing/search', () => ({ setSearchDebug: () => {} }));
const { parseTime } = await import('../src/stats');
const { details } = await import('../src/solveView');
const { isScramble, prefs } = await import('../src/prefs');
const { current, next, previous, retry } = await import('../src/scrambles');

describe('typing a time', () => {
  it.each([['15.23', 1523], ['15,23', 1523], ['1523', 1523], ['15', 1500], ['9', 900], ['952', 952], ['15.2', 1520], ['15.239', 1523], ['7523', 7523],
    ['1:05.32', 6532], ['10532', 6532], ['1:05', 6500], [' 12.00 ', 1200], ['.95', 95], ['15.', 1500]])('reads %s', (text, cs) => expect(parseTime(text)).toBe(cs));
  it.each(['', '0', '0.00', 'abc', '1:75.00', '17599', '1.2.3', '-5', '15.2345', '99:99', '1e3', '60:00'])('refuses %s', (text) => expect(parseTime(text)).toBe(null));
});

describe('solve details', () => {
  const list = [1500, 1300, 1400, 1600, 1700].map((cs, i) => ({ id: i + 1, session: 1, at: i, cs, pen: '' as const, scramble: '' }));
  it('gives the place and the averages as they stood then', () => {
    expect(details(list[1], list).map((d) => d[1])).toEqual(['1st of 5', 'from solve 5', 'from solve 12']);
    expect(details(list[4], list).map((d) => d[1])).toEqual(['5th of 5', '15.00', 'from solve 12']);
  });
  it('a DNF has no place', () => { const d = { ...list[0], pen: 'DNF' as const }; expect(details(d, [d, ...list])[0][1]).toBe('–'); });
});

describe('solving a scramble again', () => {
  it('puts it first and keeps the others waiting', () => {
    prefs.queue = ['R U', 'F2']; prefs.past = [];
    retry("L' D"); retry("L' D");
    expect(prefs.queue).toEqual(["L' D", 'R U', 'F2']);
    next(); expect(current()).toBe('R U');
    previous(); expect(current()).toBe("L' D");
  });
  it('only accepts real 3x3 moves', () => expect(["R U2 F'", '', 'x y', '<b>', 'R  U'].map(isScramble)).toEqual([true, false, false, false, false]));
});
