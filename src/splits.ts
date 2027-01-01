import { format, value, type Solve } from './stats';

// A solve in four stages. Three taps mark where they change, the fourth stops the timer.
export const STAGES = ['Cross', 'F2L', 'OLL', 'PLL'];
const COLOURS = ['#fff', '#6fa5ff', '#ffd92e', '#ff8b7f'];
const RECENT = 50;

export const goodSplits = (x: unknown, cs: number): x is number[] =>
  Array.isArray(x) && x.length === STAGES.length - 1 && x.every((v, i) => Number.isInteger(v) && v > (i ? x[i - 1] : 0) && v < cs);

/** How long each stage took, or null if the taps are not all there. */
export const stageTimes = (s: Solve): number[] | null => (goodSplits(s.splits, s.cs) ? [...s.splits, s.cs].map((t, i, all) => t - (all[i - 1] ?? 0)) : null);

export interface Stage { name: string; avg: number; share: number; good: number; best: number; room: number }
/** Each stage over the latest solves. "Good" is the quarter mark: one in four goes at least that well. */
export function stages(all: Solve[]): { count: number; list: Stage[] } {
  const times = all.filter((s) => value(s) !== Infinity).map(stageTimes).filter((t) => t !== null).slice(-RECENT);
  const mean = (i: number) => times.reduce((a, t) => a + t[i], 0) / times.length, total = STAGES.reduce((a, _, i) => a + mean(i), 0);
  return { count: times.length, list: !times.length ? [] : STAGES.map((name, i) => {
    const sorted = times.map((t) => t[i]).sort((a, b) => a - b), avg = mean(i), good = sorted[Math.floor((sorted.length - 1) / 4)];
    return { name, avg, share: avg / total, good, best: sorted[0], room: Math.max(0, avg - good) };
  }) };
}

/** What stood out in this solve, next to the ones before it. */
export function standout(s: Solve, earlier: Solve[]): string {
  const mine = stageTimes(s), usual = stages(earlier);
  if (!mine || usual.count < 5) return '';
  const gap = usual.list.map((u, i) => mine[i] - u.avg), i = gap.reduce((m, g, k) => (Math.abs(g) > Math.abs(gap[m]) ? k : m), 0);
  return Math.abs(gap[i]) < 20 ? 'Every stage was about as usual.' : `${STAGES[i]} was ${format(Math.abs(gap[i]))} ${gap[i] > 0 ? 'slower' : 'faster'} than usual.`;
}

/** One bar, cut into the four stages. */
export const stageBar = (times: number[]) => {
  const total = times.reduce((a, b) => a + b, 0);
  return `<div class="stages" role="img" aria-label="${times.map((t, i) => `${STAGES[i]} ${format(t)}`).join(', ')}">${times.map((t, i) => `<div style="flex:${Math.max(t / total, 0.09).toFixed(4)};background:${COLOURS[i]}"><span>${STAGES[i]}</span><b>${format(t)}</b></div>`).join('')}</div>`;
};

export class SplitsView {
  constructor(private dialog: HTMLDialogElement, private solves: () => Solve[], private on: () => boolean, toggle: () => void) {
    dialog.innerHTML = `<div class="top"><button data-do="toggle" class="big"></button><button data-do="close" autofocus>Close</button></div><h2></h2><p class="about"></p><div class="body"></div>`;
    dialog.onclick = (e) => {
      const d = (e.target as HTMLElement).closest<HTMLElement>('button')?.dataset.do;
      if (e.target === dialog || d === 'close') dialog.close();
      if (d === 'toggle') { toggle(); this.draw(); }
    };
  }
  open() { this.dialog.showModal(); this.draw(); }
  private draw() {
    const $ = (s: string) => this.dialog.querySelector<HTMLElement>(s)!, { count, list } = stages(this.solves());
    $('[data-do=toggle]').textContent = this.on() ? 'Turn splits off' : 'Turn splits on';
    const how = 'While solving, tap any key after the cross, after F2L and after OLL. The fourth tap stops the timer. Enter stops it at any moment.';
    if (count < 5) {
      $('h2').textContent = count ? `${5 - count} more ${count === 4 ? 'solve' : 'solves'} with splits to go` : 'See where your time goes';
      $('.about').textContent = how;
      $('.body').innerHTML = '';
      return;
    }
    const most = list.reduce((a, b) => (b.room > a.room ? b : a));
    $('h2').textContent = most.room < 10 ? 'Your stages are all very steady' : `Work on ${most.name} first`;
    $('.about').textContent = (most.room < 10 ? '' : `Your good ones are ${format(most.room)} faster than your average, more than in any other stage. `) + `If every stage went like a good one, you would average ${format(list.reduce((a, s) => a + s.good, 0))}.`;
    $('.body').innerHTML = stageBar(list.map((s) => s.avg)) + `<table><tr><th>Stage</th><th>Average</th><th>Of the solve</th><th>Good one</th><th>Best</th></tr>${list.map((s) => `<tr><td>${s.name}</td><td><b>${format(s.avg)}</b></td><td>${Math.round(s.share * 100)}%</td><td>${format(s.good)}</td><td>${format(s.best)}</td></tr>`).join('')}</table><p class="how">From your last ${count} solves with splits. One in four goes at least as well as a good one.${this.on() ? ` ${how}` : ''}</p>`;
  }
}
