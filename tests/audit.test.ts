import { describe, expect, it } from 'vitest';
import { Timer } from '../src/timer';
import { readBackup } from '../src/backup';

const wrap = (s: unknown) => JSON.stringify({ app: 'race-timer', version: 1, solves: [s] });
const ok = { session: 1, at: 2, cs: 1431, pen: '', scramble: 'R U' };

describe('stopping with both hands', () => {
  it('a second key landing just after the stop does not start inspection', () => {
    const t = new Timer(() => {});
    t.down(0); t.up(400); t.down(10000); t.up(10040); // solve stopped, first key let go
    t.down(10060); t.up(10120);
    expect(t.phase).toBe('idle');
    t.down(11000); t.up(11100);
    expect(t.phase).toBe('inspect');
  });
});

describe('backups', () => {
  it('reads a good one and skips solves already here', () => {
    expect(readBackup(wrap(ok), [])).toEqual([ok]);
    expect(readBackup(wrap(ok), [{ ...ok, id: 1, pen: '' }])).toEqual([]);
  });
  it('explains a damaged one in plain words', () => {
    for (const bad of [null, { ...ok, cs: 14.5 }, { ...ok, cs: -1 }, { ...ok, pen: 'x' }, { ...ok, at: 1e20 }])
      expect(() => readBackup(wrap(bad), [])).toThrow('This backup is damaged');
  });
});

it('a file that is not a backup is refused', () => expect(() => readBackup('hello', [])).toThrow('not a timer backup'));
