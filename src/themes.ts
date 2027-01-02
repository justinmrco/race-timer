/** What a theme decides. The cube's own sticker colours never change. */
export interface Paint { fill: string; base: string; ink: string; paper: string; accent: string }
export type Mode = 'light' | 'dark' | 'auto';
export interface Theme { id: string; name: string; light: Paint; dark: Paint }

const paint = (fill: string, base: string, ink: string, paper: string, accent: string): Paint => ({ fill, base, ink, paper, accent });
/** Nine, so the picker is the face of a cube. Order: fill behind the cube, track ahead, text, windows, highlight. */
export const THEMES: Theme[] = [
  // The original.
  { id: 'race', name: 'Race', light: paint('#ff6f9c', '#ffd92e', '#1d1238', '#ffffff', '#ffd92e'), dark: paint('#8a2450', '#1a1230', '#fff1dc', '#281d45', '#ffd92e') },
  // Threads, dyslove.design: "Lime Light + Deep Navy".
  { id: 'lime', name: 'Lime', light: paint('#c5f036', '#e6ebff', '#0e1a4a', '#ffffff', '#c5f036'), dark: paint('#3f6212', '#0c1536', '#eef7d6', '#18234f', '#c5f036') },
  // Threads, dyslove.design: "Soft Blush + Dark Teal".
  { id: 'blush', name: 'Blush', light: paint('#f8b4b8', '#fdebe4', '#0b3b40', '#ffffff', '#f8b4b8'), dark: paint('#7d3a50', '#0a2b2f', '#fde7e2', '#133d42', '#f8b4b8') },
  // Threads, mohamed.bnyls: #05322F #2C916D #05140C #155C40 #68CD9E.
  { id: 'forest', name: 'Forest', light: paint('#68cd9e', '#e3f5e9', '#05322f', '#ffffff', '#68cd9e'), dark: paint('#155c40', '#05140c', '#dff5e8', '#0c2a1e', '#68cd9e') },
  // Color Hunt: #5B1A03 #EE7022 #FFC15C #FFF4D2.
  { id: 'sunset', name: 'Sunset', light: paint('#ffa14a', '#fff4d2', '#5b1a03', '#ffffff', '#ffc15c'), dark: paint('#8c360c', '#260d04', '#fff4d2', '#3d1a0c', '#ffc15c') },
  // Color Hunt: #012DB2 #FF7BD4 #FFA4E3 #FFD0F0.
  { id: 'bubblegum', name: 'Bubblegum', light: paint('#ff8fdb', '#ffd9f3', '#01217f', '#ffffff', '#ffa4e3'), dark: paint('#012db2', '#070f3a', '#ffd0f0', '#111c56', '#ff7bd4') },
  // Color Hunt: #F0EFE0 #83D7EA #4688BD #304B8E.
  { id: 'ocean', name: 'Ocean', light: paint('#83d7ea', '#f0efe0', '#1b2c60', '#ffffff', '#83d7ea'), dark: paint('#304b8e', '#111a36', '#f0efe0', '#1d294f', '#83d7ea') },
  // Catppuccin: Latte and Mocha.
  { id: 'lavender', name: 'Lavender', light: paint('#cba6f7', '#eff1f5', '#2b2d42', '#ffffff', '#cba6f7'), dark: paint('#574283', '#1e1e2e', '#dfe5fa', '#2b2b40', '#cba6f7') },
  // Monkeytype: Serika and Serika Dark.
  { id: 'mustard', name: 'Mustard', light: paint('#e2b714', '#e9e9eb', '#232527', '#ffffff', '#e2b714'), dark: paint('#665312', '#26282b', '#ebeae0', '#36393d', '#e2b714') },
];
export const MODES: [Mode, string][] = [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Automatic']];

const DARK_ON_ACCENT = '#16102b';
/** Every colour the page uses, worked out from the five of the theme. */
export function colours(p: Paint, dark: boolean): Record<string, string> {
  return {
    'color-scheme': dark ? 'dark' : 'light', '--fill': p.fill, '--base': p.base, '--ink': p.ink, '--paper': p.paper, '--accent': p.accent,
    '--on-accent': dark ? DARK_ON_ACCENT : p.ink,
    '--ghost': dark ? p.ink : '#ffffff', // the ghost and the goal line stay light
    '--plastic': dark ? '#0b0912' : '#1d1238', // the cube's black body
  };
}
const system = matchMedia('(prefers-color-scheme: dark)');
export const isDark = (mode: Mode) => mode === 'dark' || (mode === 'auto' && system.matches);
export const onSystemChange = (run: () => void) => system.addEventListener('change', run);

export function applyTheme(id: string, mode: Mode) {
  const theme = THEMES.find((t) => t.id === id) ?? THEMES[0], dark = isDark(mode), p = dark ? theme.dark : theme.light;
  const css = Object.entries(colours(p, dark)).map(([k, v]) => `${k}:${v}`).join(';');
  document.documentElement.style.cssText = css;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', p.fill);
  try { localStorage.setItem('race-timer-paint', css); } catch { /* storage blocked */ } // index.html uses it before the first picture, so nothing flashes
}
