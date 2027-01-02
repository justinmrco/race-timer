import '@fontsource-variable/anybody/wdth.css';
import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { cubeSvg, VIEWS } from './cube';
import { adopt, prefs, PREFS_KEY, savePrefs } from './prefs';
import * as scrambles from './scrambles';
import { average, format, bestAverage, mean, needed, parseTime, remark, value, type Penalty, type Solve } from './stats';
import * as store from './store';
import { readBackup, readNames, toBackup } from './backup';
import { AutoSave } from './autosave';
import { casesOf, findCase, type CaseSet } from './cases';
import { DrillDeck, score } from './drills';
import { DrillView } from './drillView';
import { SplitsView, STAGES, goodSplits, standout } from './splits';
import { ProgressView } from './progressView';
import { ghostAt, raceFor, raceResult, type Ghost, type Race } from './ghost';
import { AverageView, SIZES } from './averageView';
import { applyTheme, isDark, onSystemChange, THEMES } from './themes';
import { ThemeView } from './themeView';
import { SolveView } from './solveView';
import { HOLD_MS, REST_MS, Timer } from './timer';

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const body = document.body;
/** On by choice, even when Windows has animations off. Ctrl+K turns them off. */
const moving = () => prefs.motion;
const COLOURS = ['#fff', '#ff4b3e', '#19c46b', '#4d8dff', '#ffd92e', '#ff8b1f', '#19c46b', '#fff', '#ff4b3e'];
const PARKED = 0.36; // where the cube waits on an empty track
const CUBE_ART = '<rect width="44" height="44" rx="7" fill="var(--plastic)"/>' + COLOURS.map((c, i) => `<rect x="${4 + (i % 3) * 12.5}" y="${4 + Math.floor(i / 3) * 12.5}" width="11" height="11" rx="2.5" fill="${c}"/>`).join('');
const RIVALS: Record<Ghost, string> = { average: 'Racing your average', best: 'Racing your best', off: 'No ghost' };
const SHOWN = 60; // dots on the track

let solves: Solve[] = [];
let drills: Solve[] = []; // practised cases, kept apart so they never touch your averages
let practice: { deck: DrillDeck; session: number } | null = null;
let selected: Solve | undefined;
let editing = false;
let progress = 0; // how far along the track the cube is, 0 to 1
let scale = 2000; // hundredths of a second across the whole track

let typing = false; // entering a time by hand
let stoppedAt = -Infinity;
let race: Race | null = null; // who is chasing this solve
let raced: { solve: Solve; race: Race } | null = null; // the chase that just ended

const deck = () => practice?.deck ?? scrambles;
/** What the screen is about: your solves, or the cases you are practising. */
const pool = () => (practice ? drills.filter((s) => s.drill?.startsWith(practice!.deck.set)) : solves);
const everything = () => [...solves, ...drills];
const inSession = () => { const id = practice?.session ?? prefs.session; return pool().filter((s) => s.session === id); };
async function load() {
  // A solve saved while reading would be missing from the answer, so read again until nothing changed.
  let all: Solve[], before: Promise<unknown>;
  do { before = saving; await before; all = await store.loadSolves(); } while (before !== saving);
  solves = all.filter((s) => !s.drill); drills = all.filter((s) => s.drill);
}
const count = (n: number, word = 'solve') => `${n} ${word}${n === 1 ? '' : 's'}`;
const sessionName = (id: number) => prefs.names[id] ?? `Session ${sessions().indexOf(id) + 1}`;
const sessions = () => [...new Set([...solves.map((s) => s.session), prefs.session])].sort((a, b) => a - b);
const bestOf = (list: Solve[]) => list.reduce((b, s) => Math.min(b, value(s)), Infinity);
/** Where a solve ended on the track. A DNF keeps the time it stopped at. */
const finish = (s: Solve) => (s.pen === 'DNF' ? s.cs : value(s));

// Saving: one change at a time, in order, so an edit never overtakes the solve it belongs to.
const otherTabs = 'BroadcastChannel' in window ? new BroadcastChannel('race-timer') : null;
let saving: Promise<unknown> = Promise.resolve();
const save = (job: () => Promise<unknown>) => {
  saving = saving.then(job).then(() => { otherTabs?.postMessage('changed'); void auto.save(); }).catch((e) => { console.error(e); toast('That change could not be saved. Export a backup to be safe.', 'Export', exportBackup); });
};

/* ---------- drawing ---------- */
let shown = '';
function setTime(text: string) {
  if (text === shown) return;
  shown = text;
  $('#num').innerHTML = [...text].map((c) => (/[.:]/.test(c) ? `<b>${c}</b>` : `<i>${c}</i>`)).join('');
}

function roll() {
  const w = $('#track').clientWidth, x = progress * w, angle = (x / 44) * 90;
  const centre = (44 / Math.SQRT2) * Math.sin(Math.PI / 4 + ((angle % 90) * Math.PI) / 180);
  $('#cube').style.transform = `translate(${x - 22}px,${92 - centre - 22}px) rotate(${angle}deg)`;
  $('#fill').style.transform = `translateX(${(progress - 1) * 100}%)`;
  document.querySelectorAll<HTMLElement>('.mark').forEach((m) => m.classList.toggle('past', progress * scale > Number(m.dataset.cs)));
}

/** The ghost behind (or ahead of) your cube at a moment of the solve. */
function drawGhost(cs: number, now: number, r: Race | null) {
  const el = $<SVGElement>('#ghost');
  el.toggleAttribute('hidden', !r);
  if (!r) return;
  const at = Math.min(0.98, ghostAt(cs, r.target) / scale), bob = moving() && timer.phase === 'run' ? 4 * Math.sin(now / 160) : 0;
  el.style.transform = `translate(${at * $('#track').clientWidth - 22}px,${18 + bob}px)`;
  el.classList.toggle('ahead', cs > r.target); // it looks back at you once it is past
}

function inspectLine(now: number) {
  const s = (now - timer.inspectedAt) / 1000;
  return s < 8 ? 'Inspecting. Hold Space when you are ready' : s < 12 ? '8 seconds used' : s < 15 ? '12 seconds used, get ready' : s < 17 ? 'Late start: +2' : 'Too late: this solve will be a DNF';
}

function drawState() {
  const held = timer.held, ready = held && timer.ready(performance.now());
  body.classList.toggle('hold', held && !ready);
  body.classList.toggle('ready', ready);
  body.classList.toggle('run', timer.phase === 'run');
  body.classList.toggle('inspect', timer.phase === 'inspect');
  if (timer.phase !== 'inspect') body.classList.remove('late');
  $('#line').textContent = typing ? typedLine() : timer.phase === 'run' ? (timer.taps ? `Now: ${STAGES[timer.splits.length]}` : '') : ready ? 'Let go to start' : held ? 'Keep holding'
    : timer.phase === 'inspect' ? inspectLine(performance.now())
    : selected ? comment(selected) : practice ? 'Hold Space to start, stop when the case is done' : 'Hold Space to solve, or tap it to inspect first';
}

/** The sentence under the time. */
function comment(s: Solve): string {
  const list = inSession();
  if (s.drill) {
    const { avg, count, best } = score(s.drill, drills);
    return `That was ${s.drill}. ` + (count === 1 ? 'Your first try at it.' : value(s) === best ? 'Your fastest yet!' : avg === null ? 'No finished try yet.' : `You average ${format(avg)} on it.`);
  }
  const extra = s.splits ? standout(s, solves.filter((x) => x.at < s.at)) : '';
  return `${raced && s === raced.solve ? raceResult(raced.race, s, list) : remark(s, list)} ${extra}`.trim();
}

/** Little poles where each stage ended. */
function drawPegs(splits: number[] = []) {
  $('#pegs').innerHTML = splits.map((cs, i) => `<i style="left:${Math.min(0.98, cs / scale) * 100}%">${STAGES[i]}</i>`).join('');
}

let side: keyof typeof VIEWS = 'front';
function turnCube() {
  side = side === 'front' ? 'back' : 'front';
  drawScramble();
  if (moving()) $('#net svg').animate([{ transform: 'rotate(-35deg) scale(.8)' }, { transform: 'none' }], { duration: 350, easing: 'cubic-bezier(.3,1.7,.5,1)' });
}

function drawScramble(failed = false) {
  const s = deck().current();
  $('#moves').textContent = s || (failed ? 'No scramble. Click to try again' : 'Mixing a scramble');
  $<HTMLButtonElement>('#prev').disabled = !deck().canGoBack();
  $<HTMLButtonElement>('#next').disabled = !s;
  $('#grip').hidden = !practice;
  $('#net').hidden = !prefs.net || prefs.focus || !s;
  if (s) $('#net').innerHTML = cubeSvg(s, side, !!practice);
}

function draw() {
  const list = inSession(), values = list.map(value), avg = mean(values), best = bestOf(pool());
  scale = Math.max((avg ?? (Number.isFinite(best) ? best * 1.25 : 1400)) * 1.45, 300);
  const at = (cs: number) => Math.min(0.98, cs / scale);

  // Dots hang under the spot where each solve finished, stacking where they would touch.
  const width = $('#track').clientWidth, rows: number[][] = [];
  const dots = list.slice(-SHOWN).map((s) => {
    const x = at(finish(s)) * width;
    let row = 0;
    while (rows[row]?.some((q) => Math.abs(q - x) < 23)) row++;
    (rows[row] ??= []).push(x);
    return { s, x, row };
  });
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b), q = (p: number) => sorted[Math.floor((sorted.length - 1) * p)];
  const speed = (s: Solve) => (s.pen === 'DNF' ? 'dnf' : sorted.length < 5 ? '' : value(s) <= q(0.25) ? 'fast' : value(s) >= q(0.75) ? 'slow' : '');
  const gap = Math.min(23, ($('#track').clientHeight - 128) / Math.max(1, rows.length - 1));
  $('#track ol').innerHTML = dots.map(({ s, x, row }) =>
    `<li class="${s === selected ? 'sel' : ''} ${speed(s)}" style="left:${x}px;top:${103 + row * gap}px${s === selected ? ';z-index:1' : ''}"><button data-i="${list.indexOf(s)}" title="${format(value(s))}" aria-label="Solve ${list.indexOf(s) + 1}, ${format(value(s))}"></button></li>`).join('');

  const step = scale > 12000 ? 3000 : scale > 6000 ? 1000 : scale > 1200 ? 500 : 100;
  const near = (cs: number) => [best, avg].some((m) => m !== null && Math.abs(at(m) - at(cs)) < 0.03);
  $('#ticks').innerHTML = Array.from({ length: Math.floor((scale * 0.98) / step) }, (_, i) => (i + 1) * step)
    .map((cs) => `<i class="${near(cs) ? 'near' : ''}" style="left:${at(cs) * 100}%">${cs / 100}</i>`).join('');

  const marks: [number, string, string][] = [];
  if (Number.isFinite(best)) marks.push([best, 'Best', at(best) * width < 80 ? '' : 'r']); // no room on its left: write on the right
  if (avg !== null && list.length > 1) marks.push([avg, 'Average', '']);
  $('#marks').innerHTML = marks.map(([cs, name, c]) => `<div class="mark ${c}" data-cs="${cs}" style="left:${at(cs) * 100}%">${name}<b>${format(cs)}</b></div>`).join('');

  const n = selected ? list.indexOf(selected) + 1 : 0;
  $('#quit').hidden = !practice;
  $('#session').textContent = `${practice ? `${practice.deck.set} practice` : sessionName(prefs.session)}, ${count(list.length)}`;
  $('#rival').textContent = RIVALS[prefs.ghost];
  $('#say').textContent = selected ? `Solve ${n}, ${format(value(selected))}${selected.pen === '+2' ? ' with +2' : ''}${selected.drill ? `, ${selected.drill}` : ''}. ${selected.scramble}` : '';
  $('#edit').classList.toggle('has', !!selected);
  $('#p2').setAttribute('aria-pressed', String(selected?.pen === '+2'));
  $('#dnf').setAttribute('aria-pressed', String(selected?.pen === 'DNF'));
  body.classList.toggle('edit', editing && !!selected);
  body.classList.toggle('focus', prefs.focus);
  body.classList.toggle('still', !moving());
  $('#focus').setAttribute('aria-pressed', String(prefs.focus));
  $('#stats').innerHTML = [values.length < 5 ? ['First average of 5 in', needed(values), ''] : ['To beat your best average of 5', needed(values), 'on your next solve'], ...SIZES.map((n) => {
    const top = bestAverage(values, n);
    return [list.length < n ? `Average of ${n}` : `<button data-avg="${n}" title="See the solves behind it">Average of ${n}</button>`, format(average(values, n)), top === null ? `after ${n} solves` : `best ${format(top)}`];
  })].map(([k, v, sub]) => `<div><dt>${k}</dt><dd>${v}</dd><dd class="sub">${sub || '&nbsp;'}</dd></div>`).join('');

  solveView.draw();
  averageView.draw();

  if (timer.phase === 'idle') {
    setTime(selected ? format(value(selected)) : '0.00');
    progress = selected ? at(finish(selected)) : PARKED;
    roll();
    drawPegs(selected && goodSplits(selected.splits, selected.cs) ? selected.splits : []);
    const ended = raced && selected === raced.solve ? raced : null;
    drawGhost(ended ? finish(ended.solve) : 0, 0, ended?.race ?? null);
  }
  drawState();
}

let toastTimer = 0;
function toast(text: string, action = '', run?: () => void, sticky = false) {
  const el = $('#toast'), b = $<HTMLButtonElement>('#toast button');
  $('#toast span').textContent = text;
  b.hidden = !action;
  b.textContent = action;
  b.onclick = () => { el.classList.remove('on'); run?.(); };
  el.classList.add('on');
  clearTimeout(toastTimer);
  if (!sticky) toastTimer = window.setTimeout(() => el.classList.remove('on'), 7000);
}

let partyTimer = 0;
function party() {
  body.classList.add('pb');
  clearTimeout(partyTimer);
  partyTimer = window.setTimeout(() => body.classList.remove('pb'), 2600);
  if (!moving()) return;
  const from = $('#cube').getBoundingClientRect();
  for (let i = 0; i < 36; i++) {
    const bit = document.createElement('div');
    bit.className = 'bit';
    Object.assign(bit.style, { left: `${from.x + 13}px`, top: `${from.y + 13}px`, background: COLOURS[i % 9] });
    body.append(bit);
    const x = (Math.random() - 0.5) * innerWidth * 0.8, up = 120 + Math.random() * innerHeight * 0.5, spin = Math.random() * 900 - 450;
    bit.animate([
      { transform: 'none', easing: 'cubic-bezier(.1,.7,.5,1)' },
      { transform: `translate(${x * 0.6}px,${-up}px) rotate(${spin / 2}deg)`, easing: 'cubic-bezier(.5,0,.9,.5)' },
      { transform: `translate(${x}px,${innerHeight}px) rotate(${spin}deg)` },
    ], { duration: 1500 + Math.random() * 900 }).finished.finally(() => bit.remove());
  }
}

/* ---------- actions ---------- */
const refill = () => { const d = deck(), mine = (failed = false) => { if (d === deck()) drawScramble(failed); }; void d.fill(() => mine(), () => mine(true)); };
function nextScramble() { side = 'front'; deck().next(); drawScramble(); refill(); }
/** Step through scrambles by hand: -1 is back, 1 is on. */
function step(way: -1 | 1) {
  if (timer.busy || (way < 0 ? !deck().canGoBack() : !deck().current())) return;
  if (way > 0) nextScramble(); else { side = 'front'; deck().previous(); drawScramble(); }
  if (moving()) $('#moves').animate([{ transform: `translateX(${way * 36}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.3,1.4,.5,1)' });
}

function record(cs: number, pen: Penalty, chase: Race | null, splits: number[] = []) {
  const drill = practice?.deck.drill(), before = bestOf(pool());
  const s: Solve = { id: 0, session: practice?.session ?? prefs.session, at: Date.now(), cs, pen, scramble: deck().current(), ...(goodSplits(splits, cs) ? { splits } : {}), ...(drill ? { drill } : {}) };
  (drill ? drills : solves).push(s);
  selected = s;
  raced = chase && { solve: s, race: chase };
  race = null;
  editing = false;
  save(() => keep(s));
  nextScramble();
  draw();
  if (moving()) $('#track .sel button')?.animate([{ transform: 'translateY(-46px) scale(.6)' }, { transform: 'scale(1.3)' }], { duration: 420, easing: 'cubic-bezier(.3,1.6,.5,1)' });
  if (value(s) < before && pool().length > 5) party();
  if (everything().length === 1) void navigator.storage?.persist?.();
}
const timer = new Timer((cs, pen, splits) => { stoppedAt = performance.now(); record(cs, pen, race, splits); });

/* Typing a time, for solves done on another timer. */
const typed = $<HTMLInputElement>('#typed');
function setTyping(on: boolean, first = '') {
  if (on && (timer.busy || windowOpen())) return;
  typing = on;
  body.classList.toggle('typing', on);
  $('#num').hidden = on;
  $('#entry').hidden = $('#entry-acts').hidden = !on;
  typed.value = first;
  if (on) typed.focus(); else typed.blur();
  drawState();
}
function typedLine() {
  const cs = parseTime(typed.value);
  return !typed.value.trim() ? 'Type your time, like 15.23 or 1523' : cs === null ? 'That does not look like a time' : `Enter saves ${format(cs)}`;
}
typed.oninput = drawState;
$<HTMLFormElement>('#entry').onsubmit = (e) => {
  e.preventDefault();
  const cs = parseTime(typed.value);
  if (cs === null) { if (moving()) typed.animate([{ transform: 'translateX(-10px)' }, { transform: 'translateX(10px)' }, { transform: 'none' }], 180); return typed.focus(); }
  if (!deck().current()) return toast('Wait a moment, the scramble is still coming');
  setTyping(false);
  record(cs, '', null);
};

const keep = async (s: Solve) => {
  if (s.id) return store.putSolve({ ...s });
  const { id: _, ...data } = s;
  s.id = await store.addSolve(data);
};
function select(s: Solve | undefined, edit = false) { body.classList.remove('pb'); selected = s; editing = edit; draw(); }
function setPenalty(pen: Penalty) {
  if (!selected) return;
  const s = selected;
  s.pen = s.pen === pen ? '' : pen;
  save(() => keep(s));
  body.classList.remove('pb');
  draw();
}
let undo: (() => void) | undefined; // also Ctrl+Z
function removeSelected() {
  const s = selected;
  if (!s) return;
  solves = solves.filter((x) => x !== s);
  drills = drills.filter((x) => x !== s);
  save(() => store.removeSolve(s.id));
  select(inSession().at(-1));
  undo = () => {
    undo = undefined;
    $('#toast').classList.remove('on');
    const back = (list: Solve[]) => [...list, s].sort((a, b) => a.at - b.at);
    if (s.drill) drills = back(drills); else solves = back(solves);
    save(() => keep(s));
    if (s.drill) return practice?.session === s.session ? select(s, true) : draw();
    leavePractice();
    prefs.session = s.session;
    savePrefs();
    select(s, true);
  };
  toast('Solve deleted', 'Undo', undo);
}
function leavePractice() { if (!practice) return; practice = null; side = 'front'; drawScramble(); refill(); }
function startPractice(set: CaseSet, names: string[]) {
  const picked = names.map(findCase).filter((c) => c !== undefined);
  practice = { deck: new DrillDeck(set, picked.length ? picked : casesOf(set), () => drills), session: Date.now() };
  raced = null;
  side = 'front';
  select(undefined);
  drawScramble();
  refill();
}
function stopPractice() { leavePractice(); select(inSession().at(-1)); }
function setSplits(on: boolean) { prefs.splits = on; savePrefs(); draw(); if (!splitsWindow.open) toast(on ? 'Splits are on. Tap after cross, F2L and OLL, then once more to stop' : 'Splits are off'); }
const namer = $<HTMLDialogElement>('#namer'), nameBox = $<HTMLInputElement>('#name');
function nameSession() { if (timer.busy || windowOpen()) return; nameBox.value = prefs.names[prefs.session] ?? ''; namer.returnValue = ''; namer.showModal(); nameBox.select(); }
namer.onclose = () => {
  if (namer.returnValue !== 'save') return;
  const name = nameBox.value.trim(), id = prefs.session, { [id]: _, ...others } = prefs.names;
  prefs.names = name ? { ...others, [id]: name } : others;
  savePrefs();
  draw();
  void auto.save();
};
function goSession(id: number) { leavePractice(); prefs.session = id; savePrefs(); select(inSession().at(-1)); }
function toggle(key: 'focus' | 'net' | 'hideTime') { prefs[key] = !prefs[key]; savePrefs(); drawScramble(); draw(); }

function setRival(mode: Ghost) {
  prefs.ghost = mode;
  savePrefs();
  draw();
  const r = raceFor(mode, inSession(), pool());
  toast(mode === 'off' ? 'No ghost. You race alone' : r ? `The ghost catches you at ${format(r.target)}. Stop before it does` : 'The ghost joins after your first solve');
}

/** New colours spread over the page from where you pressed. */
function setLook(change: Partial<Pick<typeof prefs, 'theme' | 'mode'>>, x = innerWidth / 2, y = innerHeight / 2) {
  Object.assign(prefs, change);
  savePrefs();
  const paint = () => { applyTheme(prefs.theme, prefs.mode); themeView.draw(); };
  if (!moving() || !document.startViewTransition) return paint();
  document.startViewTransition(paint).ready.then(() => {
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.documentElement.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: 450, easing: 'ease-out', pseudoElement: '::view-transition-new(root)' });
  }).catch(() => { /* skipped: the colours are in place anyway */ });
}
function setMotion(on: boolean) { prefs.motion = on; savePrefs(); draw(); if (on) party(); }

async function addExtra(extra: Omit<Solve, 'id'>[]) {
  await store.addMany(extra);
  otherTabs?.postMessage('changed');
  await refresh();
  void auto.save(); // after the refresh, so the file gets the new solves too
}
/** Reads the saved solves again, keeping your place. */
async function refresh() {
  await load();
  const at = selected?.id;
  if (!practice && !inSession().length && solves.length) { prefs.session = solves.at(-1)!.session; savePrefs(); }
  selected = inSession().find((s) => s.id === at) ?? inSession().at(-1);
  if (!timer.busy) draw();
}

/** Names from a file fill the gaps. What you called a session here stays. */
function mergeNames(names: Record<string, string>) { prefs.names = { ...names, ...prefs.names }; savePrefs(); draw(); }
const auto = new AutoSave({ solves: everything, merge: addExtra, names: () => prefs.names, mergeNames, changed: drawAuto });
function drawAuto() {
  const b = $('#auto');
  b.hidden = auto.state === 'none';
  b.classList.toggle('on', auto.state === 'on');
  b.textContent = { none: '', off: 'Save to a file', on: 'Saved to file', ask: 'Allow saving again', lost: 'File missing. Pick it again' }[auto.state];
  b.title = auto.state === 'on' ? 'Every solve is written to your file. Click to use another file' : 'Keep your solves in a real file on this computer';
}
async function autoClick() {
  try {
    if (auto.state === 'ask') await auto.resume(); else await auto.choose();
    if ((auto.state as string) === 'on') toast(`${count(everything().length)} saved to your file. New ones are added by themselves`);
  } catch (e) { if ((e as Error).name !== 'AbortError') { console.error(e); toast((e as Error).message); } }
}

function exportBackup() {
  const url = URL.createObjectURL(new Blob([toBackup(everything(), prefs.names)], { type: 'application/json' }));
  const d = new Date(), two = (n: number) => String(n).padStart(2, '0');
  Object.assign(document.createElement('a'), { href: url, download: `race-timer-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
$<HTMLInputElement>('#file').onchange = async (e) => {
  const input = e.target as HTMLInputElement, file = input.files?.[0];
  if (!file) return;
  try {
    await saving;
    const text = await file.text(), extra = readBackup(text, everything());
    mergeNames(readNames(text));
    await addExtra(extra);
    toast(extra.length ? `${count(extra.length)} added` : 'Nothing new in that backup');
  } catch (err) {
    console.error(err);
    toast((err as Error).message);
  }
  input.value = '';
};

/* ---------- search box: everything the timer can do ---------- */
type Command = { name: string; hint?: string; run: () => void };
const palette = $<HTMLDialogElement>('#palette'), query = $<HTMLInputElement>('#q');
const windowOpen = () => palette.open || chart.open || solveWindow.open || avgWindow.open || splitsWindow.open || drillWindow.open || namer.open || colorWindow.open || typing;
const chart = $<HTMLDialogElement>('#chart'), progressView = new ProgressView(chart, moving, CUBE_ART);
const solveWindow = $<HTMLDialogElement>('#solve'), solveView = new SolveView(solveWindow, {
  solve: () => selected, session: inSession, select, penalty: setPenalty, remove: () => { avgWindow.close(); removeSelected(); }, // closed, so Undo can be reached
  retry: (s) => { avgWindow.close(); side = 'front'; deck().retry(s.scramble, s.drill); drawScramble(); toast('That scramble is up. Good luck'); },
});
const splitsWindow = $<HTMLDialogElement>('#stages'), splitsView = new SplitsView(splitsWindow, () => solves, () => prefs.splits, () => setSplits(!prefs.splits));
const drillWindow = $<HTMLDialogElement>('#drill'), drillView = new DrillView(drillWindow, () => drills, { get: () => prefs.picks, set: (p) => { prefs.picks = p; savePrefs(); } }, startPractice);
const colorWindow = $<HTMLDialogElement>('#colors'), themeView = new ThemeView(colorWindow, () => prefs, setLook, CUBE_ART);
const openColors = () => { if (!timer.busy && !windowOpen()) themeView.open(); };
const openSplits = () => { if (!timer.busy && !windowOpen()) splitsView.open(); };
const openPractice = (set?: CaseSet) => { if (!timer.busy && !windowOpen()) drillView.open(set); };
const avgWindow = $<HTMLDialogElement>('#avg'), averageView = new AverageView(avgWindow, inSession, (s) => { select(s); solveView.open(); });
const openAverage = (n: number) => { if (!timer.busy && !windowOpen()) averageView.open(n); };
const openSolve = (s = selected) => { if (!s || timer.busy || windowOpen()) return; select(s); solveView.open(); };
const openProgress = () => { if (!timer.busy && !windowOpen()) progressView.open(solves); };
let matches: Command[] = [], active = 0;
let newVersion: (() => void) | undefined;

function commands(): Command[] {
  const all = sessions();
  return [
    { name: 'Start a new session', run: () => { if (solves.some((s) => s.session === prefs.session)) goSession(Date.now()); else if (practice) stopPractice(); else toast('This session is already empty'); } },
    practice ? { name: 'Stop practice', hint: 'back to your solves', run: stopPractice } : { name: 'Name this session', hint: prefs.names[prefs.session] ?? '', run: nameSession },
    { name: 'Practice PLL', hint: '21 cases', run: () => openPractice('PLL') },
    { name: 'Practice OLL', hint: '57 cases', run: () => openPractice('OLL') },
    { name: 'See your splits', hint: 'cross, F2L, OLL, PLL', run: openSplits },
    { name: prefs.splits ? 'Turn splits off' : 'Turn splits on', hint: 'tap after each stage', run: () => setSplits(!prefs.splits) },
    { name: 'Change colors', hint: THEMES.find((t) => t.id === prefs.theme)?.name ?? '', run: openColors },
    { name: isDark(prefs.mode) ? 'Light mode' : 'Dark mode', hint: 'colors', run: () => setLook({ mode: isDark(prefs.mode) ? 'light' : 'dark' }) },
    { name: 'Type a time', hint: 'from another timer', run: () => setTyping(true) },
    { name: 'See your progress', hint: 'chart', run: openProgress },
    ...(['average', 'best', 'off'] as const).filter((m) => m !== prefs.ghost).map((m) => ({ name: m === 'off' ? 'Turn the ghost off' : `Race your ${m}`, hint: 'ghost', run: () => setRival(m) })),
    ...SIZES.filter((n) => inSession().length >= n).map((n) => ({ name: `See your average of ${n}`, hint: 'solves behind it', run: () => openAverage(n) })),
    { name: prefs.focus ? 'Leave focus' : 'Focus', hint: 'hide averages and cube', run: () => toggle('focus') },
    { name: prefs.net ? 'Hide the scrambled cube' : 'Show the scrambled cube', hint: 'preview', run: () => toggle('net') },
    { name: prefs.hideTime ? 'Show the time while solving' : 'Hide the time while solving', run: () => toggle('hideTime') },
    { name: moving() ? 'Turn animations off' : 'Turn animations on', run: () => setMotion(!moving()) },
    { name: 'Next scramble', hint: 'right arrow', run: () => step(1) },
    ...(deck().canGoBack() ? [{ name: 'Previous scramble', hint: 'left arrow', run: () => step(-1) }] : []),
    ...(selected ? [
      { name: 'See this solve', hint: 'scramble and details', run: () => openSolve() },
      { name: selected.pen === '+2' ? 'Remove +2 from this solve' : 'Add +2 to this solve', run: () => setPenalty('+2') },
      { name: selected.pen === 'DNF' ? 'Remove DNF from this solve' : 'Mark this solve DNF', run: () => setPenalty('DNF') },
      { name: 'Delete this solve', run: removeSelected },
    ] : []),
    ...(newVersion ? [{ name: 'Update the timer', hint: 'new version', run: newVersion }] : []),
    ...(auto.state === 'none' ? [] : [{ name: auto.state === 'ask' ? 'Allow saving to your file again' : 'Save to a file by itself', hint: 'auto-save', run: () => void autoClick() }]),
    { name: 'Export a backup', hint: 'save file', run: exportBackup },
    { name: 'Import a backup', hint: 'load file', run: () => $<HTMLInputElement>('#file').click() },
    ...all.map((id, i) => {
      const own = solves.filter((s) => s.session === id);
      return { name: prefs.names[id] ? `Go to ${prefs.names[id]}` : `Go to session ${i + 1}`, hint: `session ${i + 1}, ${new Date(own[0]?.at ?? id).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${count(own.length)}`, run: () => goSession(id) };
    }).reverse().filter((_, i) => practice || all[all.length - 1 - i] !== prefs.session),
  ];
}
const safe = (s: string) => s.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`); // session names are typed text
function drawPalette() {
  const words = query.value.toLowerCase().split(/\s+/).filter(Boolean);
  matches = commands().filter((c) => words.every((w) => `${c.name} ${c.hint ?? ''}`.toLowerCase().includes(w)));
  active = Math.max(0, Math.min(active, matches.length - 1));
  $('#list').innerHTML = matches.map((c, i) => `<li role="option" id="opt-${i}" data-i="${i}" aria-selected="${i === active}">${safe(c.name)}<span>${safe(c.hint ?? '')}</span></li>`).join('') || '<li>Nothing matches that</li>';
  query.setAttribute('aria-activedescendant', matches.length ? `opt-${active}` : '');
  $('#list [aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
}
function openPalette(text = '') {
  if (timer.busy || windowOpen()) return;
  query.value = text;
  active = 0;
  palette.showModal();
  drawPalette();
}
function choose(i: number) { const c = matches[i]; if (c) { palette.close(); c.run(); } }
query.oninput = () => { active = 0; drawPalette(); };
palette.onkeydown = (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (matches.length) active = (active + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length; drawPalette(); }
  if (e.key === 'Enter') { e.preventDefault(); choose(active); }
};
palette.onclick = (e) => {
  const li = (e.target as Element).closest<HTMLElement>('[data-i]');
  if (li) choose(Number(li.dataset.i)); else if (e.target === palette) palette.close();
};

/* ---------- input ---------- */
let holdTimer = 0;
let source = ''; // which device is pressing, so a mouse click cannot end a key hold
function press(t: number, from: 'key' | 'pointer', stop = false) {
  if (timer.held || timer.locked) return;
  source = from;
  const wasRunning = timer.phase === 'run';
  if (!wasRunning && practice && !deck().current()) return toast('Wait a moment, the scramble is still coming'); // without it there is no case to time
  timer.down(t, stop);
  if (timer.phase === 'run') { drawPegs(timer.splits); drawState(); } // a stage mark
  if (wasRunning || !timer.held) return;
  body.classList.remove('pb');
  if (editing) { editing = false; body.classList.remove('edit'); }
  clearTimeout(holdTimer);
  holdTimer = window.setTimeout(() => { if (timer.held) { if (timer.phase === 'idle') setTime('0.00'); drawState(); } }, HOLD_MS + 5);
  drawState();
}
function release(t: number, from: 'key' | 'pointer') { if (from !== source) return; clearTimeout(holdTimer); const before = timer.phase; timer.taps = prefs.splits && !practice ? STAGES.length - 1 : 0; timer.up(t); if (timer.phase === 'run' && before !== 'run') { race = raceFor(prefs.ghost, inSession(), pool()); drawPegs(); } drawState(); drawClock(performance.now()); }

addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && timer.phase !== 'run') { e.preventDefault(); return openPalette(); }
  if (typing) {
    if (e.key === 'Escape') { e.preventDefault(); setTyping(false); }
    else if (!(e.target as Element).closest?.('#entry, button')) typed.focus();
  }
  if (windowOpen()) return;
  if (e.code === 'Space') e.preventDefault();
  if (e.repeat) return;
  if (e.key === 'Escape') { timer.cancel(); race = null; return draw(); }
  if (timer.phase === 'run') { e.preventDefault(); return press(e.timeStamp, 'key', e.key === 'Enter'); }
  if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey) && !timer.busy && undo) { e.preventDefault(); return undo(); }
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); return step(e.key === 'ArrowLeft' ? -1 : 1); }
  // A digit starts a typed time, unless it is a hand landing just after a stop.
  if (/^\d$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey && !timer.busy && !timer.locked && performance.now() - stoppedAt > REST_MS * 2) { e.preventDefault(); return setTyping(true, e.key); }
  if (e.code === 'Space' && !e.ctrlKey && !e.altKey && !e.metaKey) press(e.timeStamp, 'key');
});
addEventListener('keyup', (e) => {
  if (windowOpen()) return;
  if (e.code === 'Space') e.preventDefault();
  if (e.code === 'Space' || !timer.held) release(e.timeStamp, 'key');
});
addEventListener('pointerdown', (e) => {
  if (windowOpen() || e.button !== 0) return;
  if (timer.phase === 'run' || (e.target as Element).closest('#time')) { e.preventDefault(); press(e.timeStamp, 'pointer'); }
});
addEventListener('pointerup', (e) => { if (!windowOpen()) release(e.timeStamp, 'pointer'); });
addEventListener('pointercancel', () => { timer.blur(); draw(); });
addEventListener('blur', () => { timer.blur(); drawState(); });
addEventListener('resize', draw);

$('#track').onclick = (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-i]'); if (b) openSolve(inSession()[Number(b.dataset.i)]); };
$('#stats').onclick = (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-avg]'); if (b) openAverage(Number(b.dataset.avg)); };
$('#say').onclick = () => openSolve();
$('#type').onclick = () => setTyping(true);
$('#giveup').onclick = () => setTyping(false);
$('#p2').onclick = () => setPenalty('+2');
$('#dnf').onclick = () => setPenalty('DNF');
$('#del').onclick = removeSelected;
$('#net').onclick = turnCube;
$('#prev').onclick = () => step(-1);
$('#next').onclick = () => step(1);
$('#progress').onclick = openProgress;
$('#splits').onclick = openSplits;
$('#practice').onclick = () => openPractice(practice?.deck.set);
$('#quit').onclick = stopPractice;
$('#rival').onclick = () => setRival(prefs.ghost === 'average' ? 'best' : prefs.ghost === 'best' ? 'off' : 'average');
$('#focus').onclick = () => toggle('focus');
$('#look').onclick = openColors;
$('#open').onclick = () => openPalette();
$('#session').onclick = () => openPalette('session');
$('#moves').onclick = () => { if (deck().current()) { if (!prefs.focus) toggle('net'); } else { drawScramble(); refill(); } };

function drawClock(now: number) {
  if (timer.phase === 'run') {
    const cs = Math.max(0, Math.floor((now - timer.startedAt) / 10));
    setTime(prefs.hideTime ? '...' : format(cs));
    progress = Math.min(0.98, cs / scale);
    roll();
    drawGhost(cs, now, race);
  } else if (timer.phase === 'inspect') {
    const left = 15 - (now - timer.inspectedAt) / 1000;
    setTime(left > 0 ? String(Math.ceil(left)) : left > -2 ? '+2' : 'DNF');
    if (!timer.held && $('#line').textContent !== inspectLine(now)) drawState();
    body.classList.toggle('late', left <= 3);
  }
}

function frame(now: number) {
  requestAnimationFrame(frame);
  drawClock(now);
  if (!selected && !timer.busy && moving()) { // an empty track: the cube strolls back and forth
    progress = PARKED + 0.26 * Math.sin(now / 2600);
    roll();
  }
}

/* ---------- start ---------- */
applyTheme(prefs.theme, prefs.mode);
$('#cube').innerHTML = CUBE_ART;
try { await load(); } catch (e) { console.error(e); toast('This browser is blocking storage, so solves will not be saved', '', undefined, true); }
if (!prefs.session) { prefs.session = solves.at(-1)?.session ?? Date.now(); savePrefs(); }
selected = inSession().at(-1);
drawScramble();
draw();
refill();
requestAnimationFrame(frame);
const update = registerSW({ onNeedRefresh: () => { newVersion = () => void update(true); toast('A new version is ready', 'Reload', newVersion, true); } });
addEventListener('storage', (e) => { if (e.key === PREFS_KEY && adopt(e.newValue)) { applyTheme(prefs.theme, prefs.mode); if (!timer.busy) draw(); } });
onSystemChange(() => { applyTheme(prefs.theme, prefs.mode); themeView.draw(); });
if (otherTabs) otherTabs.onmessage = () => void refresh(); // the timer is open twice: show what the other one saved
$('#auto').onclick = () => void autoClick();
void auto.start().catch(console.error);
