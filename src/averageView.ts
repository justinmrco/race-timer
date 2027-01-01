import { average, format, value, type Solve } from './stats';

export type Which = 'latest' | 'best';
export const SIZES = [5, 12, 100];
export interface Group { start: number; solves: Solve[]; avg: number; dropped: Set<Solve> }

/** The solves behind the latest or best average of n, and the ones that do not count. */
export function group(session: Solve[], n: number, which: Which): Group | null {
  if (session.length < n) return null;
  const values = session.map(value);
  let end = values.length, avg = average(values, n)!;
  if (which === 'best') for (let i = values.length - 1; i >= n; i--) { const a = average(values, n, i)!; if (a <= avg) { avg = a; end = i; } }
  const solves = session.slice(end - n, end), cut = Math.ceil(n * 0.05);
  const order = solves.slice().sort((a, b) => (value(a) === value(b) ? 0 : value(a) - value(b)));
  return { start: end - n, solves, avg, dropped: new Set([...order.slice(0, cut), ...order.slice(-cut)]) };
}

/** The list cubers share: dropped solves in brackets, each with its scramble. */
export const asText = (g: Group) => [`Average of ${g.solves.length}: ${format(g.avg)}`, '',
  ...g.solves.map((s, i) => { const t = format(value(s)) + (s.pen === '+2' ? '+' : ''); return `${i + 1}. ${g.dropped.has(s) ? `(${t})` : t}  ${s.scramble}`.trimEnd(); })].join('\n');

export class AverageView {
  private n = 5;
  private which: Which = 'latest';
  constructor(private dialog: HTMLDialogElement, private session: () => Solve[], openSolve: (s: Solve) => void) {
    dialog.innerHTML = `<div class="top"><div role="group" aria-label="Average of">${SIZES.map((n) => `<button data-n="${n}">${n}</button>`).join('')}</div><div role="group" aria-label="Which one"><button data-which="latest">Latest</button><button data-which="best">Best</button></div><button data-do="close" autofocus>Close</button></div>
      <h2></h2><p class="about"></p><ol></ol><div class="acts"><button data-do="copy">Copy list</button></div>`;
    dialog.onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button'), d = b?.dataset;
      if (e.target === dialog || d?.do === 'close') return dialog.close();
      if (d?.n) { this.n = Number(d.n); this.draw(true); }
      if (d?.which) { this.which = d.which as Which; this.draw(true); }
      if (d?.i) openSolve(this.session()[Number(d.i)]);
      if (d?.do === 'copy') void navigator.clipboard.writeText(asText(group(this.session(), this.n, this.which)!)).then(() => { b!.textContent = 'Copied'; }, () => { b!.textContent = 'Could not copy'; });
    };
  }
  private $<T extends HTMLElement = HTMLElement>(s: string) { return this.dialog.querySelector<T>(s)!; }

  open(n: number) {
    if (this.session().length < n) return;
    this.n = n;
    this.which = 'latest';
    this.dialog.showModal();
    this.draw(true);
  }

  draw(top = false) {
    if (!this.dialog.open) return;
    const session = this.session(), g = group(session, this.n, this.which);
    if (!g) return this.dialog.close();
    const cut = g.dropped.size / 2, same = group(session, this.n, 'best')!.avg === g.avg;
    this.$('h2').textContent = format(g.avg);
    this.$('.about').textContent = `${this.which === 'best' ? 'Best' : same ? 'Latest, and your best,' : 'Latest'} average of ${this.n} this session. ${cut === 1 ? 'The fastest and slowest do' : `The ${cut} fastest and ${cut} slowest do`} not count.`;
    const slowest = Math.max(...g.solves.map(value).filter(Number.isFinite), 1);
    this.$('ol').innerHTML = g.solves.map((s, i) => {
      const v = value(s), out = g.dropped.has(s);
      return `<li class="${out ? 'out' : ''}"><button data-i="${g.start + i}" title="See this solve"><span>${g.start + i + 1}</span><b>${format(v)}${s.pen === '+2' ? '+' : ''}</b><span class="bar">${Number.isFinite(v) ? `<i style="width:${(v / slowest) * 100}%"></i>` : ''}</span><span class="say">${out ? 'not counted' : ''}</span></button></li>`;
    }).join('');
    if (top) this.$('ol').scrollTop = 0;
    this.$('[data-do=copy]').textContent = 'Copy list';
    this.dialog.querySelectorAll<HTMLButtonElement>('[data-n]').forEach((b) => { b.disabled = session.length < Number(b.dataset.n); b.setAttribute('aria-pressed', String(Number(b.dataset.n) === this.n)); });
    this.dialog.querySelectorAll<HTMLElement>('[data-which]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.which === this.which)));
  }
}
