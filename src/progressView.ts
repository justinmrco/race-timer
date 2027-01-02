import { axis, dayKey, headline, points, story, type Point, type Story, type View } from './progress';
import { prefs } from './prefs';
import { format, type Solve } from './stats';

// The chart is a hill: its ridge is your average, and the cube rolls down it as you get faster.
const H = 350, PAD = { l: 50, r: 112, t: 44, b: 34 }, CUBE = 30;
const INK = 'var(--ink)', FILL = 'var(--fill)'; // follow the theme
const VIEWS: [View, string][] = [['solves', 'Solves'], ['sessions', 'Sessions'], ['days', 'Days']];
const el = (tag: string, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const round = (cs: number) => (cs >= 6000 ? format(cs).replace('.00', '') : String(cs / 100));
type XY = [number, number];

/** A smooth curve through every point that never swings past them (Fritsch-Carlson). */
function curve(p: XY[]): string {
  if (p.length < 2) return '';
  const d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0]));
  const m = p.map((_, i) => (i === 0 ? d[0] : i === p.length - 1 ? d[i - 1] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return `M${p[0].map((v) => v.toFixed(1))}` + p.slice(1).map((q, i) => {
    const h = (q[0] - p[i][0]) / 3;
    return `C${[p[i][0] + h, p[i][1] + m[i] * h, q[0] - h, q[1] - m[i + 1] * h, q[0], q[1]].map((v) => v.toFixed(1))}`;
  }).join('');
}

export class ProgressView {
  private view: View = 'solves';
  private table = false;
  private list: Point[] = [];
  private all: Solve[] = [];
  private index = -1;
  private width = 0; // what the picture was drawn for
  private home = -1; // where the cube rests: the latest average
  private x = (_: number) => 0;
  private y = (_: number) => 0;
  constructor(private dialog: HTMLDialogElement, private moving: () => boolean, private cube: string) {
    dialog.innerHTML = `<div class="top"><h2></h2><button data-close>Close</button></div>
      <dl class="facts"></dl>
      <div class="plot" tabindex="0" role="img"><svg height="${H}"></svg><div class="tip" hidden></div></div>
      <div class="rows" hidden></div>
      <div class="bar"><div role="group" aria-label="Show by">${VIEWS.map(([v, n]) => `<button data-view="${v}">${n}</button>`).join('')}</div><p class="note"></p><button data-table></button></div>`;
    dialog.onclick = (e) => {
      const t = e.target as HTMLElement, b = t.closest<HTMLElement>('button');
      if (t === dialog || b?.dataset.close !== undefined) dialog.close();
      else if (b?.dataset.view) { this.view = b.dataset.view as View; this.draw(true); }
      else if (b?.dataset.table !== undefined) { this.table = !this.table; this.draw(); }
    };
    const plot = this.$('.plot');
    plot.onpointermove = plot.onpointerdown = (e) => {
      const at = e.clientX - plot.getBoundingClientRect().left;
      let near = 0;
      this.list.forEach((_, i) => { if (Math.abs(this.x(i) - at) < Math.abs(this.x(near) - at)) near = i; });
      if (near !== this.index) this.point(near);
    };
    plot.onpointerleave = plot.onblur = () => this.point(-1);
    plot.onkeydown = (e) => {
      const move = { ArrowLeft: -1, ArrowRight: 1, Home: -1e9, End: 1e9 }[e.key];
      if (move === undefined) return;
      e.preventDefault();
      const from = this.index < 0 ? this.list.length : this.index;
      this.point(Math.max(0, Math.min(this.list.length - 1, from + move)));
    };
    new ResizeObserver(() => { if (dialog.open && plot.clientWidth && plot.clientWidth !== this.width) this.draw(); }).observe(plot);
  }
  private $<T extends HTMLElement = HTMLElement>(s: string) { return this.dialog.querySelector<T>(s)!; }

  open(all: Solve[]) {
    this.all = all;
    // Start with the longest view that has something to show.
    if (new Set(all.map((s) => dayKey(s.at))).size >= 3) this.view = 'days';
    else if (new Set(all.map((s) => s.session)).size >= 3) this.view = 'sessions';
    else this.view = 'solves';
    this.table = false;
    this.dialog.showModal();
    this.draw(true);
  }

  private draw(fresh = false) {
    this.point(-1); // a reading from the previous picture no longer applies
    const solves = this.view === 'solves';
    this.list = points(this.all, this.view).map((p) => (p.session !== undefined && prefs.names[p.session] ? { ...p, label: `${prefs.names[p.session]}, ${p.label.split(', ')[1]}` } : p));
    const empty = !this.list.length, s = story(this.all, this.view, this.list);
    this.$('h2').textContent = headline(this.all, this.view);
    this.dialog.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === this.view)));
    this.$('.bar').hidden = empty;
    this.$('[data-table]').textContent = this.table ? 'Show chart' : 'Show table';
    this.$('.plot').hidden = this.table || empty;
    this.$('.rows').hidden = !this.table || empty;
    this.facts(s);
    const { min, max, ticks } = axis(this.list, s.goal);
    const over = this.list.filter((p) => p.solve !== undefined && p.solve > max).length;
    this.$('.note').textContent = this.table ? '' : solves
      ? `Each dot is a solve. The hill is your average of 12.${over ? ` ${over} very slow or DNF at the top.` : ''}`
      : 'The hill is your average. White dots are your best.';
    if (this.table) return this.drawTable();
    if (!empty) this.hill(s, min, max, ticks, fresh);
  }

  private facts(s: Story) {
    const unit = { solves: 'Average of 12 now', sessions: 'Latest session', days: 'Latest day' }[this.view];
    const rows: [string, string, string][] = [];
    if (s.now !== null) rows.push([unit, format(s.now), s.then !== null ? `started at ${format(s.then)}` : 'your starting point']);
    if (s.best !== null) rows.push(['Fastest solve', format(s.best), 'of all your solves']);
    if (s.goal !== null && s.now !== null) rows.push(['Next goal', `Under ${round(s.goal)}`, `${((s.now - s.goal) / 100).toFixed(2)} seconds to go`]);
    this.$('.facts').replaceChildren(...rows.map(([a, b, c]) => { const d = el('div'); d.append(el('dt', a), el('dd', b), el('dd', c, 'sub')); return d; }));
  }

  private hill(s: Story, min: number, max: number, ticks: number[], fresh: boolean) {
    const plot = this.$('.plot'), svg = plot.querySelector('svg')!, w = plot.clientWidth, n = this.list.length, solves = this.view === 'solves';
    plot.setAttribute('aria-label', `${this.$('h2').textContent}. Use the left and right arrow keys to read each point.`);
    if (!w) return;
    this.width = w;
    svg.setAttribute('width', String(w));
    const inner = w - PAD.l - PAD.r, floor = H - PAD.b;
    this.x = (i) => PAD.l + (n === 1 ? inner / 2 : (i / (n - 1)) * inner);
    this.y = (cs) => floor - ((Math.min(cs, max) - min) / (max - min)) * (floor - PAD.t);
    const { x, y } = this;

    // The ridge is split where there is no average, so nothing is invented in between.
    const runs: number[][] = [];
    this.list.forEach((p, i) => { if (p.avg === null) return; const r = runs.at(-1); if (r && r.at(-1) === i - 1) r.push(i); else runs.push([i]); });
    const ridges = runs.map((r) => {
      const at = r.map((i): XY => [x(i), y(this.list[i].avg!)]);
      return { path: at.length > 1 ? curve(at) : `M${at[0][0] - 24},${at[0][1]}h48`, from: at.length > 1 ? at[0][0] : at[0][0] - 24, to: at.length > 1 ? at.at(-1)![0] : at[0][0] + 24 };
    });
    this.home = this.list.findLastIndex((p) => p.avg !== null);

    const grid = ticks.map((t) => `<line x1="${PAD.l}" x2="${w - PAD.r}" y1="${y(t)}" y2="${y(t)}" stroke="${INK}" stroke-opacity=".13"/><text x="${PAD.l - 10}" y="${y(t) + 5}" text-anchor="end">${t % 100 ? format(t) : round(t)}</text>`).join('');
    const hill = ridges.map((r) => `<path d="${r.path}L${r.to},${floor}L${r.from},${floor}Z" fill="${FILL}"/>`).join('');
    const ridge = ridges.map((r) => `<path d="${r.path}" fill="none" stroke="${INK}" stroke-width="${solves ? 3 : 4}" stroke-linejoin="round" stroke-linecap="round"/>`).join('');

    // Date labels: one where the day changes, skipping any that would touch.
    let lastX = -99, lastDay = 0;
    const dates = this.list.map((p, i) => {
      const k = dayKey(p.at);
      if (k === lastDay) return '';
      lastDay = k;
      if (x(i) - lastX < 66 || x(i) > w - 36) return '';
      lastX = x(i);
      return `<text x="${x(i)}" y="${H - 11}" text-anchor="middle">${new Date(p.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</text>`;
    }).join('');

    const white = (i: number, v: number, r: number) => `<circle cx="${x(i)}" cy="${y(v)}" r="${r}" fill="var(--paper)" stroke="${INK}" stroke-width="2.5"/>`;
    let marks = '';
    if (solves) marks = this.list.map((p, i) => (p.best !== null ? '' : `<circle cx="${x(i)}" cy="${y(p.solve!)}" r="${n > 120 ? 3 : 4}" fill="${INK}" fill-opacity=".3"/>`)).join('') + this.list.map((p, i) => (p.best !== null ? white(i, p.best, 5.5) : '')).join('');
    else {
      const best = this.list.map((p, i): XY | null => (p.best === null ? null : [x(i), y(p.best)])).filter((p) => p !== null);
      marks = `<path d="${curve(best)}" fill="none" stroke="${INK}" stroke-width="1.5" stroke-opacity=".55"/>` + (n <= 45 ? this.list.map((p, i) => (p.best === null ? '' : white(i, p.best, 5))).join('') : '');
    }

    let flagX = -99;
    const flags = s.flags.slice().reverse().filter((f) => { const fx = x(f.index); if (flagX !== -99 && flagX - fx < 92) return false; flagX = fx; return true; }).map((f) => {
      const fx = x(f.index), fy = y(this.list[f.index].avg!), top = Math.max(6, fy - 60), left = fx + 80 > w - PAD.r ? fx - 74 : fx; // near the end it hangs to the left, above the cube
      return `<path d="M${fx},${fy}V${top}" stroke="${INK}" stroke-width="2.5"/><rect x="${left}" y="${top}" width="74" height="24" rx="5" fill="${INK}"/><text class="flag" x="${left + 9}" y="${top + 17}">Under ${round(f.under)}</text>`;
    }).join('');

    const g = s.goal === null ? '' : `<line x1="${PAD.l}" x2="${w - PAD.r}" y1="${y(s.goal)}" y2="${y(s.goal)}" stroke="var(--ghost)" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/><text class="goal" x="${w - PAD.r + 24}" y="${y(s.goal) + 5}">Goal ${round(s.goal)}</text>`;
    const last = this.home < 0 ? null : this.list[this.home].avg!;
    let ly = last === null ? 0 : y(last) - 8;
    if (s.goal !== null && last !== null && y(s.goal) - ly < 22) ly = y(s.goal) - 22;
    const label = last === null ? `<text x="${w / 2}" y="${PAD.t - 16}" text-anchor="middle">${solves ? `Your hill starts after ${12 - Math.min(11, n)} more ${n === 11 ? 'solve' : 'solves'}` : 'No finished solves here yet'}</text>` : `<text class="end" x="${w - PAD.r + 24}" y="${ly + 5}">${format(last)}</text>`;
    svg.innerHTML = `${hill}${grid}${g}${marks}${ridge}${flags}${dates}${label}<circle class="pick" r="6" fill="${FILL}" stroke="${INK}" stroke-width="3" visibility="hidden"/>${last === null ? '' : `<g class="cube"><g transform="translate(${-CUBE / 2},${-CUBE - 1}) scale(${CUBE / 44})">${this.cube}</g></g>`}`;
    if (last === null) return;
    this.park(this.home);
    if (fresh && this.moving()) this.rollIn(svg.querySelector<SVGGElement>('.cube')!, ridges.at(-1)!.path, runs.at(-1)!.length > 1);
  }

  /** Puts the cube on the ridge at a point. CSS slides it there. */
  private park(i: number) {
    const cube = this.dialog.querySelector<SVGGElement>('.cube'), avg = this.list[i]?.avg;
    if (cube && avg != null) cube.style.transform = `translate(${this.x(i)}px,${this.y(avg)}px)`;
  }

  private rollIn(cube: SVGGElement, d: string, far: boolean) {
    if (!far) return;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    const len = path.getTotalLength(), turns = Math.max(1, Math.round(len / (CUBE * 4))), steps = 60;
    const inner = cube.firstElementChild as SVGGElement, half = CUBE / 2;
    cube.animate(Array.from({ length: steps + 1 }, (_, k) => { const p = path.getPointAtLength((len * k) / steps); return { transform: `translate(${p.x}px,${p.y}px)` }; }), { duration: 1500, easing: 'cubic-bezier(.45,0,.25,1)' });
    const fit = `translate(${-half}px,${-CUBE - 1}px) scale(${CUBE / 44})`;
    inner.animate([{ transform: `translate(0px,${-half}px) rotate(${-360 * turns}deg) translate(0px,${half}px) ${fit}` }, { transform: `translate(0px,${-half}px) rotate(0deg) translate(0px,${half}px) ${fit}` }], { duration: 1500, easing: 'cubic-bezier(.45,0,.25,1)' });
  }

  private point(i: number) {
    this.index = i;
    if (this.list[i]) this.dialog.querySelectorAll('.cube, .cube g').forEach((e) => e.getAnimations().forEach((a) => { if (!(a instanceof CSSTransition)) a.cancel(); }));
    const tip = this.$('.tip'), pick = this.dialog.querySelector('.pick'), p = this.list[i];
    tip.hidden = !p;
    pick?.setAttribute('visibility', 'hidden');
    if (!p) return this.park(this.home);
    this.park(p.avg === null ? this.home : i);
    const solves = this.view === 'solves', x = this.x(i), mark = solves ? p.solve! : p.best;
    if (mark !== null) { pick?.setAttribute('cx', String(x)); pick?.setAttribute('cy', String(this.y(mark))); pick?.setAttribute('visibility', 'visible'); }
    const rows: [string, string][] = solves
      ? [[format(p.solve!), p.best !== null ? 'new best!' : 'this solve'], ...(p.avg !== null ? [[format(p.avg), 'average of 12'] as [string, string]] : [])]
      : [[format(p.avg), 'average'], [format(p.best), 'best'], ...(p.low !== undefined ? [[`${format(p.low)} to ${format(p.high!)}`, 'for half of them'] as [string, string]] : [])];
    tip.replaceChildren(el('p', p.label + (solves ? '' : `, ${p.count} ${p.count === 1 ? 'solve' : 'solves'}`)), ...rows.map(([v, name]) => { const r = el('div'); r.append(el('b', v), el('span', name)); return r; }));
    const w = this.$('.plot').clientWidth, tw = tip.offsetWidth;
    tip.style.left = `${Math.max(6, x + 24 + tw > w ? x - 24 - tw : x + 24)}px`;
  }

  private drawTable() {
    const solves = this.view === 'solves', t = el('table'), head = el('tr');
    for (const h of solves ? ['Solve', 'Time', 'Average of 12'] : [this.view === 'days' ? 'Day' : 'Session', 'Solves', 'Average', 'Best']) head.append(el('th', h));
    t.append(head, ...this.list.slice().reverse().map((p) => {
      const r = el('tr');
      for (const c of solves ? [p.label, format(p.solve!) + (p.best !== null ? ', new best' : ''), format(p.avg)] : [p.label, String(p.count), format(p.avg), format(p.best)]) r.append(el('td', c));
      return r;
    }));
    this.$('.rows').replaceChildren(t);
  }
}
