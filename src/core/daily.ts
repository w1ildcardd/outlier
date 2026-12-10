import type { PromptDef } from '../data/types.ts';
import { ALL_PROMPTS } from '../data/index.ts';

export const SET_SIZE = 5;
const EPOCH = Date.UTC(2026, 11, 10); // OUTLIER #1 = 10 Dec 2026

export function localDateKey(d = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function dayNumber(d = new Date()): number {
  const utc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.floor((utc - EPOCH) / 86_400_000) + 1;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick SET_SIZE prompts, spread over categories where possible. */
function pick(rand: () => number): PromptDef[] {
  const pool = [...ALL_PROMPTS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const out: PromptDef[] = [];
  const cats = new Set<string>();
  for (const p of pool) if (out.length < SET_SIZE && !cats.has(p.cat)) (out.push(p), cats.add(p.cat));
  for (const p of pool) if (out.length < SET_SIZE && !out.includes(p)) out.push(p);
  return out;
}

export function dailySet(d = new Date()): PromptDef[] {
  return pick(rng(hash('outlier:' + localDateKey(d))));
}

export function practiceSet(): PromptDef[] {
  return pick(rng((Math.random() * 2 ** 32) >>> 0));
}
