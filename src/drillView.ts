import { caseSvg } from './cube';
import { casesOf, type CaseSet } from './cases';
import { score } from './drills';
import { format, type Solve } from './stats';

/** Choose what to practise, and see how fast you are at every case. */
export class DrillView {
  private set: CaseSet = 'PLL';
  constructor(private dialog: HTMLDialogElement, private drills: () => Solve[], private picks: { get(): string[]; set(p: string[]): void }, start: (set: CaseSet, names: string[]) => void) {
    dialog.innerHTML = `<div class="top"><div role="group" aria-label="Cases"><button data-set="PLL">PLL</button><button data-set="OLL">OLL</button></div><button data-do="close">Close</button></div>
      <h2></h2><p class="about"></p><div class="acts"><button data-do="start" class="big" autofocus></button><button data-do="slow">Pick my 5 slowest</button><button data-do="clear">Clear picks</button></div><div class="grid"></div>`;
    dialog.onclick = (e) => {
      const d = (e.target as HTMLElement).closest<HTMLElement>('button')?.dataset;
      if (e.target === dialog || d?.do === 'close') return dialog.close();
      if (d?.set) { this.set = d.set as CaseSet; this.draw(true); }
      if (d?.case) { const p = picks.get(); picks.set(p.includes(d.case) ? p.filter((x) => x !== d.case) : [...p, d.case]); this.draw(); }
      if (d?.do === 'clear') { picks.set(this.others()); this.draw(); }
      if (d?.do === 'slow') { picks.set([...this.others(), ...this.slowest()]); this.draw(); }
      if (d?.do === 'start') { dialog.close(); start(this.set, this.mine()); }
    };
  }
  private mine() { return this.picks.get().filter((p) => p.startsWith(this.set)); }
  private others() { return this.picks.get().filter((p) => !p.startsWith(this.set)); }
  private slowest() { const all = this.drills(); return casesOf(this.set).map((c) => ({ n: c.name, a: score(c.name, all).avg })).filter((c) => c.a !== null).sort((a, b) => b.a! - a.a!).slice(0, 5).map((c) => c.n); }

  open(set?: CaseSet) { if (set) this.set = set; this.dialog.showModal(); this.draw(true); }

  private draw(top = false) {
    const $ = <T extends HTMLElement>(s: string) => this.dialog.querySelector<T>(s)!, all = this.drills(), list = casesOf(this.set), mine = this.mine(), slow = this.slowest();
    const done = list.filter((c) => score(c.name, all).count).length, focused = (document.activeElement as HTMLElement | null)?.dataset?.case;
    $('h2').textContent = !done ? `Practise ${this.set}` : slow.length < 5 ? `${done} of ${list.length} cases tried` : `Slowest: ${slow[0].slice(4)}, ${slow[1].slice(4)} and ${slow[2].slice(4)}`;
    $('.about').textContent = `${this.set === 'PLL' ? 'Stop when the cube is solved.' : 'Stop when the top is all yellow.'} New and slow cases come up more often. These times stay out of your sessions and averages.`;
    $('[data-do=start]').textContent = mine.length ? `Practise ${mine.length === 1 ? mine[0] : `these ${mine.length}`}` : `Practise all ${list.length}`;
    $('[data-do=slow]').hidden = slow.length < 5;
    $('[data-do=clear]').hidden = !mine.length;
    this.dialog.querySelectorAll<HTMLElement>('[data-set]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.set === this.set)));
    $('.grid').innerHTML = list.map((c) => {
      const s = score(c.name, all);
      return `<button data-case="${c.name}" aria-pressed="${mine.includes(c.name)}" title="${c.alg}">${caseSvg(c.setup, this.set)}<b>${c.name.slice(4)}</b><span>${s.avg === null ? (s.count ? 'DNF' : 'new') : format(s.avg)}</span></button>`;
    }).join('');
    if (top) $('.grid').scrollTop = 0;
    if (focused) $(`[data-case="${focused}"]`)?.focus();
  }
}
