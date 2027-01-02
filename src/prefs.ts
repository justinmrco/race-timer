import type { Ghost } from './ghost';
import type { Mode } from './themes';

export const prefs = { ghost: 'average' as Ghost, focus: false, net: true, hideTime: false, session: 0, queue: [] as string[], past: [] as string[], names: {} as Record<string, string>, splits: false, picks: [] as string[], motion: true, theme: 'race', mode: 'light' as Mode };
/** Plain 3x3 moves, the only kind the cube drawing understands. */
export const isScramble = (s: unknown): s is string => typeof s === 'string' && /^([UDLRFB][2']?( |$))+$/.test(s);
/** Session names by session id, without anything damaged. */
export const cleanNames = (x: unknown): Record<string, string> => Object.fromEntries(Object.entries(x && typeof x === 'object' ? x : {})
  .filter(([k, v]) => /^\d+$/.test(k) && typeof v === 'string' && v.trim()).map(([k, v]) => [k, (v as string).trim().slice(0, 40)]));
const look = (from: { theme?: unknown; mode?: unknown }) => { if (typeof from.theme === 'string') prefs.theme = from.theme; if (['light', 'dark', 'auto'].includes(from.mode as string)) prefs.mode = from.mode as Mode; };
const KEY = 'race-timer';
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  // Take only values of the expected kind, so old or damaged settings cannot break the start.
  for (const k of ['focus', 'net', 'hideTime', 'motion', 'splits'] as const) if (typeof saved[k] === 'boolean') prefs[k] = saved[k];
  if (['average', 'best', 'off'].includes(saved.ghost)) prefs.ghost = saved.ghost;
  look(saved);
  prefs.names = cleanNames(saved.names);
  if (Array.isArray(saved.picks)) prefs.picks = saved.picks.filter((p: unknown) => typeof p === 'string');
  if (Number.isFinite(saved.session)) prefs.session = saved.session;
  for (const k of ['queue', 'past'] as const) if (Array.isArray(saved[k])) prefs[k] = saved[k].filter(isScramble);
} catch { /* start with defaults */ }
/** Another tab saved its settings: take over what you typed or picked there, so this tab cannot undo it. */
export function adopt(text: string | null) {
  try { const other = JSON.parse(text ?? ''); look(other); prefs.names = cleanNames(other.names); if (Array.isArray(other.picks)) prefs.picks = other.picks.filter((p: unknown) => typeof p === 'string'); return true; } catch { return false; }
}
export const PREFS_KEY = KEY;
export const savePrefs = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* storage blocked */ } };
