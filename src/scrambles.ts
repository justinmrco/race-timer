import { randomScrambleForEvent } from 'cubing/scramble';
import { setSearchDebug } from 'cubing/search';
import { prefs, savePrefs } from './prefs';

// A few random-state scrambles are kept ready, so the next one is instant.
setSearchDebug({ prioritizeEsbuildWorkaroundForWorkerInstantiation: true }); // the way that works once bundled
const READY = 4;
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
export function next() { prefs.queue.shift(); savePrefs(); }
