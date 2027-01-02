import { isDark, MODES, THEMES, type Mode } from './themes';

/** Pick a theme and light or dark. Every press shows at once, behind the window too. */
export class ThemeView {
  constructor(private dialog: HTMLDialogElement, private now: () => { theme: string; mode: Mode }, pick: (change: { theme?: string; mode?: Mode }, x: number, y: number) => void, cube: string) {
    dialog.innerHTML = `<div class="top"><div role="group" aria-label="Light or dark">${MODES.map(([m, name]) => `<button data-mode="${m}"${m === 'auto' ? ' title="Same as your computer"' : ''}>${name}</button>`).join('')}</div><button data-close autofocus>Close</button></div>
      <h2>Pick your colors</h2><div class="nine">${THEMES.map((t) => `<button data-theme="${t.id}"><span class="mini"><b>12.34</b><svg viewBox="0 0 44 44" aria-hidden="true">${cube}</svg></span>${t.name}</button>`).join('')}</div>`;
    dialog.onclick = (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (e.target === dialog || b?.dataset.close !== undefined) return dialog.close();
      if (!b) return;
      const r = b.getBoundingClientRect();
      pick(b.dataset.theme ? { theme: b.dataset.theme } : { mode: b.dataset.mode as Mode }, r.x + r.width / 2, r.y + r.height / 2);
    };
  }
  open() { this.draw(); this.dialog.showModal(); }
  draw() {
    const { theme, mode } = this.now(), side = isDark(mode) ? 'dark' : 'light';
    this.dialog.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    this.dialog.querySelectorAll<HTMLElement>('[data-theme]').forEach((b, i) => {
      const p = THEMES[i][side], mini = b.querySelector<HTMLElement>('.mini')!;
      b.setAttribute('aria-pressed', String(b.dataset.theme === theme));
      mini.style.cssText = `--fill:${p.fill};--base:${p.base};--ink:${p.ink}`;
    });
  }
}
