import { cubeSvg } from './cube';
import { findCase } from './cases';
import { stageBar, stageTimes } from './splits';
import { isScramble } from './prefs';
import { average, format, value, type Penalty, type Solve } from './stats';

interface Actions {
  solve(): Solve | undefined; // the one being looked at
  session(): Solve[];
  select(s: Solve): void;
  penalty(p: Penalty): void;
  remove(): void;
  retry(s: Solve): void;
}

const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');

/** How a solve did against the rest of its session. */
export function details(s: Solve, session: Solve[]): [string, string][] {
  const all = session.map(value), v = value(s), end = session.indexOf(s) + 1;
  const place = v === Infinity ? '–' : all.length === 1 ? 'Only one yet' : `${ordinal(all.filter((x) => x < v).length + 1)} of ${all.length}`;
  return [['Place in session', place], ...[5, 12].map((n): [string, string] => [`Average of ${n} then`, end < n ? `from solve ${n}` : format(average(all, n, end))])];
}

/** Everything about one solve: time, scramble, both sides of the cube, and what you can do with it. */
export class SolveView {
  constructor(private dialog: HTMLDialogElement, private act: Actions) {
    dialog.innerHTML = `<div class="top"><p class="when"></p><span><button data-go="-1" title="Left arrow key">Earlier</button><button data-go="1" title="Right arrow key">Later</button><button data-do="close" autofocus>Close</button></span></div>
      <div class="main"><div><h2></h2><dl></dl></div><div class="cubes"></div></div>
      <div class="split"></div><p class="moves"></p><p class="alg"></p>
      <div class="acts"><button data-do="retry" class="big">Solve it again</button><button data-do="copy">Copy scramble</button><i></i><button data-pen="+2">+2</button><button data-pen="DNF">DNF</button><button data-do="delete">Delete</button></div>`;
    dialog.onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (e.target === dialog) return dialog.close();
      if (b?.dataset.go) this.go(Number(b.dataset.go));
      if (b?.dataset.pen) act.penalty(b.dataset.pen as Penalty);
      if (b?.dataset.do === 'close') dialog.close();
      if (b?.dataset.do === 'delete') { dialog.close(); act.remove(); }
      if (b?.dataset.do === 'retry') { dialog.close(); act.retry(act.solve()!); }
      if (b?.dataset.do === 'copy') void navigator.clipboard.writeText(act.solve()!.scramble).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Could not copy'; });
    };
    dialog.onkeydown = (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      this.go(e.key === 'ArrowLeft' ? -1 : 1);
    };
  }
  private $<T extends HTMLElement = HTMLElement>(s: string) { return this.dialog.querySelector<T>(s)!; }
  private go(way: number) {
    const list = this.act.session(), to = list[list.indexOf(this.act.solve()!) + way];
    if (to) this.act.select(to);
  }

  open() {
    if (!this.act.solve()) return;
    this.dialog.showModal();
    this.draw();
  }

  draw() {
    if (!this.dialog.open) return;
    const s = this.act.solve(), list = this.act.session();
    if (!s) return this.dialog.close();
    const n = list.indexOf(s) + 1, good = isScramble(s.scramble);
    this.$('.when').textContent = `Solve ${n}, ${new Date(s.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`;
    this.$('h2').textContent = format(value(s));
    const facts = details(s, list);
    const drill = findCase(s.drill), times = stageTimes(s);
    if (drill) facts.unshift(['Case', drill.name]);
    this.$('.alg').textContent = drill ? `One way to solve ${drill.name}: ${drill.alg}` : '';
    this.$('.split').innerHTML = times ? stageBar(times) : '';
    if (s.pen) facts.unshift(['Without the penalty', format(s.cs)]);
    this.$('dl').replaceChildren(...facts.map(([k, v]) => {
      const row = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = k; dd.textContent = v; row.append(dt, dd);
      return row;
    }));
    this.$('.moves').textContent = s.scramble || 'No scramble was saved with this solve';
    this.$('.cubes').innerHTML = good ? `<figure>${cubeSvg(s.scramble, 'front', !!drill)}<figcaption>Front</figcaption></figure><figure>${cubeSvg(s.scramble, 'back', !!drill)}<figcaption>Back</figcaption></figure>` : '';
    this.$('[data-do=retry]').hidden = !good;
    this.$('[data-do=copy]').hidden = !s.scramble;
    this.$('[data-do=copy]').textContent = 'Copy scramble';
    this.$<HTMLButtonElement>('[data-go="-1"]').disabled = n <= 1;
    this.$<HTMLButtonElement>('[data-go="1"]').disabled = n >= list.length;
    this.dialog.querySelectorAll<HTMLElement>('[data-pen]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pen === s.pen)));
  }
}
