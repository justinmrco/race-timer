type Vec = number[];
// normal, right, down, colour
const FACES: Record<string, [Vec, Vec, Vec, string]> = {
  U: [[0, 1, 0], [1, 0, 0], [0, 0, 1], '#ffffff'],
  L: [[-1, 0, 0], [0, 0, 1], [0, -1, 0], '#ff8a00'],
  F: [[0, 0, 1], [1, 0, 0], [0, -1, 0], '#0fae4e'],
  R: [[1, 0, 0], [0, 0, -1], [0, -1, 0], '#e3192f'],
  B: [[0, 0, -1], [-1, 0, 0], [0, -1, 0], '#1f5fff'],
  D: [[0, -1, 0], [1, 0, 0], [0, 0, -1], '#ffe100'],
};
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Quarter turn clockwise, seen from outside along n. */
const turn = (v: Vec, n: Vec): Vec => {
  const d = dot(v, n);
  return [v[1] * n[2] - v[2] * n[1] + n[0] * d, v[2] * n[0] - v[0] * n[2] + n[1] * d, v[0] * n[1] - v[1] * n[0] + n[2] * d];
};

/** Face letters after a scramble, nine per face, read left to right and top to bottom. */
export function applyScramble(scramble: string): Record<string, string> {
  const stickers = Object.entries(FACES).flatMap(([face, [n, r, d]]) =>
    Array.from({ length: 9 }, (_, i) => ({ face, n, p: n.map((x, j) => x + r[j] * ((i % 3) - 1) + d[j] * (Math.floor(i / 3) - 1)) })));
  for (const move of scramble.split(/\s+/).filter(Boolean)) {
    const n = FACES[move[0]][0];
    for (let q = move[1] === '2' ? 2 : move[1] === "'" ? 3 : 1; q--;)
      for (const s of stickers) if (dot(s.p, n) === 1) { s.p = turn(s.p, n); s.n = turn(s.n, n); }
  }
  return Object.fromEntries(Object.entries(FACES).map(([face, [n, r, d]]) => {
    const out = Array<string>(9);
    for (const s of stickers) if (dot(s.n, n) === 1) out[(dot(s.p, d) + 1) * 3 + dot(s.p, r) + 1] = s.face;
    return [face, out.join('')];
  }));
}

/** The three faces you can see: from the front (U, F, R), or after turning the cube over (D, L, B). */
export const VIEWS = { front: ['U', 'F', 'R'], back: ['D', 'L', 'B'] };

/** Last-layer practice is held with yellow on top, so these colours trade places. */
const FLIP: Record<string, string> = { U: 'D', D: 'U', L: 'R', R: 'L', F: 'F', B: 'B' };
const colour = (c: string, yellowTop: boolean) => FACES[yellowTop ? FLIP[c] : c][3];

/** A last-layer case seen from above, with the edge of each side around it. */
export function caseSvg(setup: string, set: 'PLL' | 'OLL'): string {
  const s = applyScramble(setup), back = (x: string) => [...x.slice(0, 3)].reverse();
  const fill = (c: string) => (set === 'OLL' ? (c === 'U' ? FACES.D[3] : '#b9b4c6') : colour(c, true));
  const box = (c: string, x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${fill(c)}" stroke="var(--plastic)" stroke-width="1.5"/>`;
  return `<svg viewBox="0 0 60 60" aria-hidden="true">${[...s.U].map((c, i) => box(c, 9 + (i % 3) * 14, 9 + Math.floor(i / 3) * 14, 14, 14)).join('')}${[0, 1, 2].map((i) => box(back(s.B)[i], 9 + i * 14, 2, 14, 5) + box(s.F[i], 9 + i * 14, 53, 14, 5) + box(s.L[i], 2, 9 + i * 14, 5, 14) + box(back(s.R)[i], 53, 9 + i * 14, 5, 14)).join('')}</svg>`;
}

export function cubeSvg(scramble: string, view: keyof typeof VIEWS, yellowTop = false): string {
  const state = applyScramble(scramble);
  const project = ([x, y, z]: Vec) => {
    if (view === 'back') [x, y, z] = [-z, -y, -x]; // a real rotation, so nothing is mirrored
    return `${((x - z) * 0.866).toFixed(3)},${((x + z) * 0.5 - y).toFixed(3)}`;
  };
  const quad = (f: string, x: number, y: number, size: number) => {
    const [n, r, d] = FACES[f];
    return [[x, y], [x + size, y], [x + size, y + size], [x, y + size]]
      .map(([a, b]) => project(n.map((v, j) => v * 1.5 + r[j] * (a - 1.5) + d[j] * (b - 1.5)))).join(' ');
  };
  const label = (view === 'front') !== yellowTop ? (yellowTop ? 'white, red and blue sides' : 'white, green and red sides') : yellowTop ? 'yellow, green and orange sides' : 'yellow, orange and blue sides';
  return `<svg viewBox="-2.8 -3.2 5.6 6.4" role="img" aria-label="The scrambled cube, ${label}"><g stroke-linejoin="round">` +
    VIEWS[view].map((f) => `<polygon points="${quad(f, 0, 0, 3)}" fill="var(--plastic)" stroke="var(--plastic)" stroke-width=".16"/>`).join('') +
    VIEWS[view].map((f) => [...state[f]].map((c, i) =>
      `<polygon points="${quad(f, (i % 3) + 0.11, Math.floor(i / 3) + 0.11, 0.78)}" fill="${colour(c, yellowTop)}" stroke="${colour(c, yellowTop)}" stroke-width=".14"/>`).join('')).join('') + '</g></svg>';
}
