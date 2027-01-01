import { beforeEach, describe, expect, it, vi } from 'vitest';
let made = 0;
vi.mock('cubing/scramble', () => ({ randomScrambleForEvent: async () => `new ${++made}` }));
vi.mock('cubing/search', () => ({ setSearchDebug: () => {} }));
const { prefs } = await import('../src/prefs');
const { canGoBack, current, fill, next, previous } = await import('../src/scrambles');

describe('stepping through scrambles', () => {
  beforeEach(() => { prefs.queue = ['A', 'B', 'C']; prefs.past = []; });
  it('goes back to the same scrambles and on again in order', () => {
    expect(canGoBack()).toBe(false);
    next(); next();
    expect(current()).toBe('C');
    previous(); previous();
    expect([current(), canGoBack()]).toEqual(['A', false]);
    next();
    expect(current()).toBe('B');
  });
  it('does nothing when there is nothing before', () => { previous(); expect(current()).toBe('A'); });
  it('never remembers an empty scramble', async () => {
    next(); next(); next(); next(); next();
    expect([current(), prefs.past]).toEqual(['', ['A', 'B', 'C']]);
    await fill(() => {}, () => {});
    expect(prefs.queue).toHaveLength(4);
    previous();
    expect(current()).toBe('C');
  });
  it('keeps only the last 50', () => {
    prefs.queue = Array.from({ length: 70 }, (_, i) => String(i));
    for (let i = 0; i < 60; i++) next();
    expect([prefs.past.length, prefs.past[0], current()]).toEqual([50, '10', '60']);
  });
});
