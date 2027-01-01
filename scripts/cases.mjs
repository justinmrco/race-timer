// Proves every last-layer case and writes src/cases.json. Run: node scripts/cases.mjs
import { writeFileSync } from 'node:fs';
import { Alg } from 'cubing/alg';
import { cube3x3x3 } from 'cubing/puzzles';
import { experimentalSolve3x3x3IgnoringCenters as solve } from 'cubing/search';

export const PLL = {
  Aa: "x R' U R' D2 R U' R' D2 R2 x'", Ab: "x R2 D2 R U R' D2 R U' R x'", E: "x' R U' R' D R U R' D' R U R' D R U' R' D' x",
  F: "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R", Ga: "R2 U R' U R' U' R U' R2 U' D R' U R D'", Gb: "R' U' R U D' R2 U R' U R U' R U' R2 D",
  Gc: "R2 U' R U' R U R' U R2 U D' R U' R' D", Gd: "R U R' U' D R2 U' R U' R' U R' U R2 D'", H: "M2 U M2 U2 M2 U M2",
  Ja: "x R2 F R F' R U2 r' U r U2 x'", Jb: "R U R' F' R U R' U' R' F R2 U' R'", Na: "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'",
  Nb: "R' U R U' R' F' U' F R U R' F R' F' R U' R", Ra: "R U' R' U' R U R D R' U' R D' R' U2 R'", Rb: "R2 F R U R U' R' F' R U2 R' U2 R",
  T: "R U R' U' R' F R2 U' R' U' R U R' F'", Ua: "M2 U M U2 M' U M2", Ub: "M2 U' M U2 M' U' M2", V: "R' U R' U' y R' F' R2 U' R' U R' F R F",
  Y: "F R U' R' U' R U R' F' R U R' U' R' F R F'", Z: "M' U M2 U M2 U M' U2 M2",
};
export const OLL = [
  "R U2 R2 F R F' U2 R' F R F'", "F R U R' U' F' f R U R' U' f'", "f R U R' U' f' U' F R U R' U' F'", "f R U R' U' f' U F R U R' U' F'",
  "r' U2 R U R' U r", "r U2 R' U' R U' r'", "r U R' U R U2 r'", "r' U' R U' R' U2 r", "R U R' U' R' F R2 U R' U' F'", "R U R' U R' F R F' R U2 R'",
  "r U R' U R' F R F' R U2 r'", "M' R' U' R U' R' U2 R U' R r'", "F U R U' R2 F' R U R U' R'", "R' F R U R' F' R F U' F'", "r' U' r R' U' R U r' U r",
  "r U r' R U R' U' r U' r'", "R U R' U R' F R F' U2 R' F R F'", "r U R' U R U2 r2 U' R U' R' U2 r", "M U R U R' U' M' R' F R F'", "r U R' U' M2 U R U' R' U' M'",
  "R U2 R' U' R U R' U' R U' R'", "R U2 R2 U' R2 U' R2 U2 R", "R2 D' R U2 R' D R U2 R", "r U R' U' r' F R F'", "F' r U R' U' r' F R", "R U2 R' U' R U' R'", "R U R' U R U2 R'",
  "r U R' U' r' R U R U' R'", "R U R' U' R U' R' F' U' F R U R'", "F R' F R2 U' R' U' R U R' F2", "R' U' F U R U' R' F' R", "L U F' U' L' U L F L'",
  "R U R' U' R' F R F'", "R U R2 U' R' F R U R U' F'", "R U2 R2 F R F' R U2 R'", "L' U' L U' L' U L U L F' L' F", "F R' F' R U R U' R'", "R U R' U R U' R' U' R' F R F'",
  "L F' L' U' L U F U' L'", "R' F R U R' U' F' U R", "R U R' U R U2 R' F R U R' U' F'", "R' U' R U' R' U2 R F R U R' U' F'", "F' U' L' U L F", "F U R U' R' F'",
  "F R U R' U' F'", "R' U' R' F R F' U R", "R' U' R' F R F' R' F R F' U R", "F R U R' U' R U R' U' F'", "r U' r2 U r2 U r2 U' r", "r' U r2 U' r2 U' r2 U r'",
  "F U R U' R' U R U' R' F'", "R U R' U R U' B U' B' R'", "r' U' R U' R' U R U' R' U2 r", "r U R' U R U' R' U R U2 r'",
  "R' F R U R U' R2 F' R2 U' R' U R U R'", "r U r' U R U' R' U R U' R' r U' r'", "R U R' U' M' U R U' r'",
];

const k = await cube3x3x3.kpuzzle(), solved = k.defaultPattern();
const ROT = ['', 'x', 'x2', "x'", 'z', "z'"].flatMap((a) => ['', 'y', 'y2', "y'"].map((b) => `${a} ${b}`.trim()));
const upright = (p) => ROT.map((r) => p.applyAlg(r)).find((q) => q.patternData.CENTERS.pieces.every((c, i) => c === i)); // put the cube back in your hands the same way
/** The position an algorithm solves. */
export const before = (alg) => {
  // Undo from solved, in the grip the algorithm starts with.
  const p = solved.applyAlg(new Alg(alg).invert());
  return upright(p);
};
const AUF = ['', 'U', 'U2', "U'"];
export const f2l = ({ patternData: { EDGES: e, CORNERS: c } }) => e.pieces.slice(4).every((x, i) => x === i + 4) && c.pieces.slice(4).every((x, i) => x === i + 4) && [...e.orientation.slice(4), ...c.orientation.slice(4)].every((x) => x === 0);
const top = (p) => [...p.patternData.EDGES.orientation.slice(0, 4), ...p.patternData.CORNERS.orientation.slice(0, 4)];
const perm = (p) => [...p.patternData.EDGES.pieces.slice(0, 4), ...p.patternData.CORNERS.pieces.slice(0, 4)];
/** The same case, whichever way the top layer is turned. */
export const ollId = (p) => AUF.map((u) => top(p.applyAlg(u)).join('')).sort()[0];
export const pllId = (p) => AUF.flatMap((u) => AUF.map((v) => perm(solved.applyAlg(v).applyTransformation(p.experimentalToTransformation()).applyAlg(u)).join(''))).sort()[0];
export const edges = (p) => { const o = p.patternData.EDGES.orientation.slice(0, 4), n = o.filter((x) => !x).length; return n === 0 ? 'dot' : n === 4 ? 'cross' : o[0] === o[2] ? 'line' : 'L'; };

if (process.argv[1].endsWith('cases.mjs')) {
  const bad = [], out = [], seen = new Map();
  const dots = [1, 2, 3, 4, 17, 18, 19, 20], cross = [21, 22, 23, 24, 25, 26, 27], line = [13, 14, 15, 16, 33, 34, 39, 40, 45, 46, 51, 52, 55, 56, 57];
  const list = [...Object.entries(PLL).map(([n, a]) => [`PLL ${n}`, a]), ...OLL.map((a, i) => [`OLL ${i + 1}`, a])];
  for (const [name, alg] of list) {
    const p = before(alg), isPll = name[0] === 'P';
    if (!f2l(p)) { bad.push(`${name}: breaks the first two layers`); continue; }
    if (isPll && top(p).some(Boolean)) bad.push(`${name}: top is not one colour`);
    if (!isPll && !top(p).some(Boolean)) bad.push(`${name}: nothing to orient`);
    const id = name.slice(0, 3) + (isPll ? pllId(p) : ollId(p));
    if (seen.has(id)) bad.push(`${name} is the same case as ${seen.get(id)}`);
    seen.set(id, name);
    if (!isPll) { const n = +name.slice(4), want = dots.includes(n) ? 'dot' : cross.includes(n) ? 'cross' : line.includes(n) ? 'line' : 'L'; if (edges(p) !== want) bad.push(`${name}: has a ${edges(p)}, should be ${want}`); }
    out.push({ name, alg, setup: (await solve(p)).invert().toString().replaceAll("2'", '2') });
  }
  for (const c of out) { const p = solved.applyAlg(c.setup), q = before(c.alg); if (!p.isIdentical(q)) bad.push(`${c.name}: setup is wrong`); }
  console.log(`${out.length} cases, ${seen.size} different`, bad.length ? bad : 'all proved');
  if (!bad.length) writeFileSync(new URL('../src/cases.json', import.meta.url), `[\n${out.map((c) => '  ' + JSON.stringify(c)).join(',\n')}\n]\n`);
  process.exit(bad.length ? 1 : 0);
}
