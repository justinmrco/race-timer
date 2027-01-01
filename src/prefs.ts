import type { Ghost } from './ghost';

export const prefs = { ghost: 'average' as Ghost, focus: false, net: true, hideTime: false, session: 0, queue: [] as string[], past: [] as string[], motion: true };
const KEY = 'race-timer';
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  // Take only values of the expected kind, so old or damaged settings cannot break the start.
  for (const k of ['focus', 'net', 'hideTime', 'motion'] as const) if (typeof saved[k] === 'boolean') prefs[k] = saved[k];
  if (['average', 'best', 'off'].includes(saved.ghost)) prefs.ghost = saved.ghost;
  if (Number.isFinite(saved.session)) prefs.session = saved.session;
  for (const k of ['queue', 'past'] as const) if (Array.isArray(saved[k])) prefs[k] = saved[k].filter((s: unknown) => typeof s === 'string' && /^([UDLRFB][2']?( |$))+$/.test(s));
} catch { /* start with defaults */ }
export const savePrefs = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* storage blocked */ } };
