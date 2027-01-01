import { expect, it } from 'vitest';
import { bestAverage, needed, remark, value, type Solve } from '../src/stats';

it('a 5,000 solve session stays quick', () => {
  const list: Solve[] = Array.from({ length: 5000 }, (_, i) => ({ id: i + 1, session: 1, at: i, cs: 1300 + ((i * 7919) % 500), pen: '', scramble: '' }));
  const t = performance.now(), v = list.map(value);
  needed(v); [5, 12, 100].forEach((n) => bestAverage(v, n));
  const stats = performance.now() - t;
  remark(list.at(-1)!, list);
  const line = performance.now() - t - stats;
  console.log(`stats ${stats.toFixed(0)} ms, line ${line.toFixed(0)} ms`);
  expect(stats + line).toBeLessThan(400);
});
