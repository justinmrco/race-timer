import { openDB } from 'idb';
import { readBackup, readNames, toBackup } from './backup';
import type { Solve } from './stats';

// Keeps a real file on the computer in step with the solves (Chrome and Edge only).
export type State = 'none' | 'off' | 'on' | 'ask' | 'lost';
type Handle = FileSystemFileHandle & {
  queryPermission?(o: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission?(o: { mode: 'readwrite' }): Promise<PermissionState>;
};
type Picker = (o: object) => Promise<Handle>;
const pick = () => (window as unknown as { showSaveFilePicker?: Picker }).showSaveFilePicker;

// Kept apart from the solves, so this feature can never get in the way of them.
const db = openDB('race-timer-file', 1, { upgrade: (d) => { d.createObjectStore('kv'); } });
const RW = { mode: 'readwrite' } as const;

export class AutoSave {
  state: State = 'none';
  private handle?: Handle;
  private dirty = false;
  private writing?: Promise<void>;
  constructor(private o: {
    solves: () => Solve[];
    names: () => Record<string, string>;
    merge: (extra: Omit<Solve, 'id'>[]) => Promise<void>; // the file has solves we do not
    mergeNames: (names: Record<string, string>) => void;
    changed: () => void;
  }) {}

  private set(s: State) { if (s !== this.state) { this.state = s; this.o.changed(); } }

  async start() {
    if (!pick()) return;
    this.handle = (await (await db).get('kv', 'handle')) as Handle | undefined;
    if (!this.handle) return this.set('off');
    const p = (await this.handle.queryPermission?.(RW)) ?? 'granted';
    if (p !== 'granted') return this.set('ask');
    this.set('on');
    await this.save();
  }

  /** Call from a click: the browser shows its own file dialog. */
  async choose() {
    const handle = await pick()!({
      id: 'race-timer', suggestedName: 'race-timer-solves.json',
      types: [{ description: 'Timer backup', accept: { 'application/json': ['.json'] } }],
    });
    await this.pull(handle); // throws for a file that is not ours, before anything is written
    this.handle = handle;
    await (await db).put('kv', handle, 'handle');
    this.set('on');
    await this.save();
  }

  /** Call from a click: asks the browser for access to the same file again. */
  async resume() {
    if (((await this.handle?.requestPermission?.(RW)) ?? 'granted') !== 'granted') return;
    this.set('on');
    await this.save();
  }

  private async pull(handle: Handle) {
    const text = await (await handle.getFile()).text();
    if (!text.trim()) return;
    const extra = readBackup(text, this.o.solves());
    this.o.mergeNames(readNames(text));
    if (extra.length) await this.o.merge(extra);
  }

  save(): Promise<void> {
    this.dirty = true;
    return (this.writing ??= this.run().finally(() => { this.writing = undefined; }));
  }

  private async run() {
    while (this.dirty && this.state === 'on' && this.handle) {
      this.dirty = false;
      try {
        const kv = await db;
        // Someone else changed the file (another browser, a synced folder): take in their solves first.
        if ((await this.handle.getFile()).lastModified !== (await kv.get('kv', 'seen'))) await this.pull(this.handle);
        const out = await this.handle.createWritable(); // the old file stays until close() succeeds
        await out.write(toBackup(this.o.solves(), this.o.names()));
        await out.close();
        await kv.put('kv', (await this.handle.getFile()).lastModified, 'seen');
      } catch (e) {
        console.error(e);
        this.set((e as Error).name === 'NotAllowedError' ? 'ask' : 'lost');
      }
    }
  }
}
