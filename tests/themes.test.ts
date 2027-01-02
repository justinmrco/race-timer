import { expect, test, vi } from 'vitest';
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }));
const { THEMES, colours } = await import('../src/themes');

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lin = (x: number) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const light = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
/** Contrast of text on a background, the text at some opacity. */
const contrast = (text: string, back: string, opacity = 1) => {
  const b = rgb(back), t = rgb(text).map((x, i) => x * opacity + b[i] * (1 - opacity)), [hi, lo] = [light(t), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const lab = (h: string) => {
  const [r, g, b] = rgb(h).map(lin);
  const [l, m, s] = [0.4122 * r + 0.5363 * g + 0.0515 * b, 0.2119 * r + 0.6807 * g + 0.1074 * b, 0.0883 * r + 0.2817 * g + 0.63 * b].map(Math.cbrt);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
};
const apart = (a: string, b: string) => 100 * Math.hypot(...lab(a).map((x, i) => x - lab(b)[i]));

test('nine themes, each its own', () => {
  expect(THEMES.length).toBe(9);
  expect(new Set(THEMES.map((t) => t.id)).size).toBe(9);
});
for (const t of THEMES) for (const mode of ['light', 'dark'] as const) {
  test(`${t.name} ${mode} is easy to read`, () => {
    const p = t[mode], c = colours(p, mode === 'dark'), low: string[] = [];
    const need = (name: string, got: number, min: number) => { if (got < min) low.push(`${name} ${got.toFixed(2)} < ${min}`); };
    for (const on of ['fill', 'base', 'paper'] as const) need(`text on ${on}`, contrast(p.ink, p[on]), on === 'fill' ? 5.5 : 7);
    for (const on of ['fill', 'base'] as const) { need(`ticks on ${on}`, contrast(p.ink, p[on], 0.85), 4.5); need(`passed on ${on}`, contrast(p.ink, p[on], 0.8), 3); }
    need('hint on paper', contrast(p.ink, p.paper, 0.7), 4.5);
    need('shortcut on base', contrast(p.ink, p.base, 0.7), 4.5);
    need('text on accent', contrast(c['--on-accent'], p.accent), 5.5);
    need('hint on accent', contrast(c['--on-accent'], p.accent, 0.85), 4.5);
    need('fill against base', apart(p.fill, p.base), 12);
    if (mode === 'dark') need('windows against the page', apart(p.paper, p.base), 4);
    expect(low).toEqual([]);
  });
}
