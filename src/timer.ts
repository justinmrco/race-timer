import type { Penalty } from './stats';

export const HOLD_MS = 300;
/** After a stop, ignore presses this long: the second hand often lands a moment later. */
export const REST_MS = 400;
export type Phase = 'idle' | 'inspect' | 'run';

/** Key and pointer timing. Uses event timestamps, so a slow frame never changes a result. */
export class Timer {
  phase: Phase = 'idle';
  held = false;
  startedAt = 0;
  inspectedAt = 0;
  private downAt = 0;
  private stoppedAt = -Infinity;
  locked = false; // the press that stopped the solve must be let go first
  private pen: Penalty = '';
  constructor(private onStop: (cs: number, pen: Penalty) => void) {}

  get busy() { return this.phase !== 'idle' || this.held; }
  ready(t: number) { return this.held && t - this.downAt >= HOLD_MS; }

  down(t: number) {
    if (this.phase === 'run') {
      this.locked = true;
      this.phase = 'idle';
      this.stoppedAt = t;
      this.onStop(Math.max(1, Math.floor((t - this.startedAt) / 10)), this.pen);
    } else if (!this.held && !this.locked && t - this.stoppedAt >= REST_MS) {
      this.held = true;
      this.downAt = t;
    }
  }

  up(t: number) {
    if (this.locked) { this.locked = false; return; }
    if (!this.held) return;
    const go = this.ready(t);
    this.held = false;
    if (go) {
      this.pen = this.phase === 'inspect' ? inspectionPenalty(t - this.inspectedAt) : '';
      this.phase = 'run';
      this.startedAt = t;
    } else if (this.phase === 'idle') {
      this.phase = 'inspect';
      this.inspectedAt = t;
    }
  }

  cancel() { this.held = false; this.phase = 'idle'; }
  /** The window lost focus: a key release may never arrive. */
  blur() { this.held = false; this.locked = false; }
}

export const inspectionPenalty = (ms: number): Penalty => (ms > 17000 ? 'DNF' : ms > 15000 ? '+2' : '');
