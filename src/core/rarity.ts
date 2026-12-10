// How OUTLIER judges rarity (see RARITY.md for the full design).
//
// 1. Each prompt has a seeded frequency table: what an imagined panel of 1000 people answered.
// 2. A typed answer is normalised (case, accents, articles, punctuation, plurals, spaces) and
//    matched against every canonical answer and alias: exact first, then a small typo allowance.
// 3. Matched answers score by how many of the 1000 gave them (log scale). Valid answers that
//    no one on the panel gave are UNICORNs. Anything not on the list is rejected, with a retry.
// 4. Later (party / online), live counts get blended in: share = (seed + live) / (1000 + liveTotal).
import type { PromptDef } from '../data/types.ts';

export const PANEL = 1000;

export type TierId = 'herd' | 'niche' | 'rare' | 'outlier' | 'unicorn';

export interface Tier {
  id: TierId;
  name: string;
  /** Lowest count (out of PANEL) that still lands in this tier; tiers checked top-down. */
  min: number;
  color: string;
  emoji: string;
  blurb: string;
}

// Ordered common → rarest. Index doubles as "how far the reveal ladder climbs".
export const TIERS: Tier[] = [
  { id: 'herd', name: 'HERD', min: 100, color: '#9aa6c4', emoji: '⬜', blurb: 'Everyone thought of that' },
  { id: 'niche', name: 'NICHE', min: 30, color: '#35e8c6', emoji: '🟩', blurb: 'A fair few said it' },
  { id: 'rare', name: 'RARE', min: 8, color: '#8f7dff', emoji: '🟪', blurb: 'Not many went there' },
  { id: 'outlier', name: 'OUTLIER', min: 1, color: '#ff4fa3', emoji: '🟥', blurb: 'Almost nobody said that' },
  { id: 'unicorn', name: 'UNICORN', min: 0, color: '#ffd84d', emoji: '🦄', blurb: 'Nobody on the panel said it' },
];

export function tierFor(count: number): Tier {
  if (count <= 0) return TIERS[4];
  if (count >= 100) return TIERS[0];
  if (count >= 30) return TIERS[1];
  if (count >= 8) return TIERS[2];
  return TIERS[3];
}

export const UNICORN_POINTS = 150;
export const MAX_POINTS = UNICORN_POINTS;

/** Points for an answer given by `count` of the 1000-person panel. Log scale, 5..100, unicorn 150. */
export function pointsFor(count: number): number {
  if (count <= 0) return UNICORN_POINTS;
  const p = Math.round(100 * (1 - Math.log10(count + 1) / 3));
  return Math.max(5, Math.min(100, p));
}

// ---------------------------------------------------------------- normalising

const ARTICLE = /^(a|an|the|some)\s+/;

export function clean(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(ARTICLE, '')
    .trim();
}

/** Match key: cleaned with spaces removed ("Ice Cream" → "icecream"). */
export function keyOf(s: string): string {
  return clean(s).replace(/ /g, '');
}

/**
 * Plural-insensitive keys for a phrase: the key itself plus the last word with a plural
 * ending stripped ("tomatoes" → tomato/tomatoe, "berries" → berry, "shoes" → shoe/sho).
 * Both the data and the typed answer go through this, so either side may be plural.
 */
export function keyVariants(s: string): string[] {
  const k = keyOf(s);
  if (!k) return [];
  const out = [k];
  if (k.length > 4) {
    if (k.endsWith('ies')) out.push(k.slice(0, -3) + 'y');
    if (k.endsWith('es')) out.push(k.slice(0, -2));
    if (k.endsWith('s') && !k.endsWith('ss')) out.push(k.slice(0, -1));
  }
  return out;
}

/** Optimal-string-alignment distance with an early exit above `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const n = a.length, m = b.length;
  let prev2 = new Array<number>(m + 1).fill(0);
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  let cur = new Array<number>(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    [prev2, prev, cur] = [prev, cur, prev2];
  }
  return prev[m];
}

/** Typos allowed for a key of this length. Short words must be exact. */
export function typoAllowance(len: number): number {
  if (len <= 4) return 0;
  if (len <= 7) return 1;
  return 2;
}

// ---------------------------------------------------------------- compiled prompts

export interface Entry {
  display: string;
  count: number;
  keys: string[];
}

export interface Prompt {
  def: PromptDef;
  entries: Entry[];
  byKey: Map<string, Entry>;
  /** Panel answers, most common first (for the "what the panel said" bars). */
  top: Entry[];
  total: number;
}

function parseList(src: string, withCount: boolean): Entry[] {
  const out: Entry[] = [];
  for (const raw of src.split(';')) {
    const part = raw.trim();
    if (!part) continue;
    // "=count" may sit on the canonical name or after the last alias
    let count = 0;
    const names = part.split('|').map((s) => {
      const m = /^(.*?)\s*=\s*(\d+)\s*$/.exec(s);
      if (m && withCount) count = Number(m[2]);
      return (m ? m[1] : s).trim();
    });
    const [display] = names;
    const keys = [...new Set(names.map(keyOf).filter(Boolean))];
    out.push({ display, count, keys });
  }
  return out;
}

const cache = new Map<string, Prompt>();

export function compile(def: PromptDef): Prompt {
  const hit = cache.get(def.id);
  if (hit) return hit;
  const byKey = new Map<string, Entry>();
  const entries: Entry[] = [];
  // Exact names win over plural-stripped variants of other names. An entry that shares a key
  // with an earlier one ("golden doodle" / "goldendoodle") is the same answer: merge it.
  for (const e of [...parseList(def.answers, true), ...parseList(def.tail, false)]) {
    const owner = e.keys.map((k) => byKey.get(k)).find(Boolean);
    if (owner) {
      owner.count += e.count;
      for (const k of e.keys) if (!byKey.has(k)) (byKey.set(k, owner), owner.keys.push(k));
      continue;
    }
    entries.push(e);
    for (const k of e.keys) byKey.set(k, e);
  }
  for (const e of entries)
    for (const k of e.keys) for (const v of keyVariants(k)) if (!byKey.has(v)) byKey.set(v, e);
  const top = entries.filter((e) => e.count > 0).sort((a, b) => b.count - a.count);
  const total = top.reduce((s, e) => s + e.count, 0) || PANEL;
  const p: Prompt = { def, entries, byKey, top, total };
  cache.set(def.id, p);
  return p;
}

// ---------------------------------------------------------------- judging

export type Verdict =
  | { kind: 'empty' }
  | { kind: 'invalid'; typed: string; reason: string }
  | {
      kind: 'valid';
      typed: string;
      entry: Entry;
      /** Count scaled to a panel of exactly PANEL people. */
      count: number;
      share: number;
      tier: Tier;
      points: number;
      fuzzy: boolean;
    };

export function judge(prompt: Prompt, typed: string): Verdict {
  const t = typed.trim();
  if (!t) return { kind: 'empty' };
  if (t.length > 48) return { kind: 'invalid', typed: t, reason: 'Too long' };
  const k = keyOf(t);
  if (!k || !/[a-z]/.test(k)) return { kind: 'invalid', typed: t, reason: 'Not a word' };

  let entry: Entry | undefined;
  for (const v of keyVariants(t)) {
    entry = prompt.byKey.get(v);
    if (entry) break;
  }
  let fuzzy = false;
  if (!entry) {
    const max = typoAllowance(k.length);
    if (max > 0) {
      let best: Entry | undefined;
      let bestD = max + 1;
      for (const [key, e] of prompt.byKey) {
        if (typoAllowance(key.length) === 0) continue; // never fuzz onto short words
        const d = editDistance(k, key, max);
        if (d < bestD || (d === bestD && best && e.count > best.count)) {
          best = e;
          bestD = d;
        }
      }
      if (best && bestD <= max) {
        entry = best;
        fuzzy = true;
      }
    }
  }
  if (!entry) return { kind: 'invalid', typed: t, reason: 'Not on our list' };

  const count = Math.round((entry.count / prompt.total) * PANEL);
  return {
    kind: 'valid',
    typed: t,
    entry,
    count,
    share: count / PANEL,
    tier: tierFor(count),
    points: pointsFor(count),
    fuzzy,
  };
}
