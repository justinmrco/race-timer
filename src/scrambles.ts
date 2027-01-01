import { randomScrambleForEvent } from 'cubing/scramble';
import { setSearchDebug } from 'cubing/search';
import { prefs, savePrefs } from './prefs';

// A few random-state scrambles are kept ready, so the next one is instant.
setSearchDebug({ prioritizeEsbuildWorkaroundForWorkerInstantiation: true }); // the way that works once bundled
const READY = 4;
const KEEP = 50; // how far back you can go
let filling = false;

export const current = () => prefs.queue[0] ?? '';

export async function fill(changed: () => void, failed: () => void) {
  if (filling) return;
  filling = true;
  try {
    while (prefs.queue.length < READY) {
      prefs.queue.push((await randomScrambleForEvent('333')).toString());
      savePrefs();
      if (prefs.queue.length === 1) changed();
    }
  } catch (e) { console.error(e); if (!prefs.queue.length) failed(); } finally { filling = false; }
}
export const canGoBack = () => prefs.past.length > 0;
export function next() {
  const used = prefs.queue.shift();
  if (used) prefs.past = [...prefs.past, used].slice(-KEEP);
  savePrefs();
}
/** Puts an old scramble up next. The waiting ones follow after it. */
export function retry(scramble: string, _drill?: string) { if (scramble !== current()) prefs.queue.unshift(scramble); savePrefs(); }
/** Back to the scramble before this one. This one stays next in line. */
export function previous() {
  const last = prefs.past.pop();
  if (last) prefs.queue.unshift(last);
  savePrefs();
}
