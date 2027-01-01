import { openDB } from 'idb';
import type { Solve } from './stats';

const db = openDB('race-timer', 1, { upgrade: (d) => { d.createObjectStore('solves', { keyPath: 'id', autoIncrement: true }); } });

export const loadSolves = async (): Promise<Solve[]> => ((await (await db).getAll('solves')) as Solve[]).sort((a, b) => a.at - b.at);
export const addSolve = async (s: Omit<Solve, 'id'>) => (await (await db).add('solves', s)) as number;
export const putSolve = async (s: Solve) => { await (await db).put('solves', s); };
export const removeSolve = async (id: number) => { await (await db).delete('solves', id); };
export async function addMany(list: Omit<Solve, 'id'>[]) {
  const tx = (await db).transaction('solves', 'readwrite');
  await Promise.all([...list.map((s) => tx.store.add(s)), tx.done]);
}
