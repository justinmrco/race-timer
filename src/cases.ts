import cases from './cases.json';

// Every PLL and OLL case, with a proved algorithm and a setup in plain face turns. Written by scripts/cases.mjs.
export type CaseSet = 'PLL' | 'OLL';
export interface Case { name: string; alg: string; setup: string }
export const CASES: Case[] = cases;
export const casesOf = (set: CaseSet) => CASES.filter((c) => c.name.startsWith(set));
export const findCase = (name?: string) => CASES.find((c) => c.name === name);
