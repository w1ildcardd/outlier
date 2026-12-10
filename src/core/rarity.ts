// How OUTLIER judges rarity (see RARITY.md for the full design).
//
// 1. Each prompt has a seeded frequency table: what an imagined panel of 1000 people answered.
// 2. A typed answer is normalised (case, accents, articles, punctuation, plurals, spaces) and
//    matched against every canonical answer and alias: exact first, then a small typo allowance.
// 3. Matched answers score by how many of the 1000 gave them (log scale). Valid answers that
//    no one on the panel gave reach the CORE. Anything not on the list is rejected, with a retry.
// 4. Later (party / online), live counts get blended in: share = (seed + live) / (1000 + liveTotal).
import type { PromptDef } from '../data/types.ts';

export const PANEL = 1000;

export type TierId = 'surface' | 'bedrock' | 'cavern' | 'crystal' | 'magma' | 'core';

export interface Tier {
  id: TierId;
  name: string;
  /** Lowest count (out of PANEL) that still lands in this tier; tiers checked rarest-last. */
  min: number;
  /** Highest count in this tier (for labels). */
  max: number;
  color: string;
  /** Second colour for gradients (layer art, chips). */
  deep: string;
  /** Share-text square. */
  square: string;
  blurb: string;
}

// The word dives through the earth: common answers stop at the surface, the rarest reach the core.
// Ordered common → rarest; the index is how many layers the dive breaks through.
export const TIERS: Tier[] = [
  { id: 'surface', name: 'SURFACE', min: 120, max: 1000, color: '#aab3bd', deep: '#59626d', square: '⬜', blurb: 'Everyone’s first thought' },
  { id: 'bedrock', name: 'BEDROCK', min: 40, max: 119, color: '#47c99c', deep: '#16654f', square: '🟩', blurb: 'A common pick' },
  { id: 'cavern', name: 'CAVERN', min: 12, max: 39, color: '#4f9dff', deep: '#1c4c8c', square: '🟦', blurb: 'Off the beaten path' },
  { id: 'crystal', name: 'CRYSTAL', min: 4, max: 11, color: '#8ce9ff', deep: '#2a7d94', square: '💎', blurb: 'A rare find' },
  { id: 'magma', name: 'MAGMA', min: 1, max: 3, color: '#ff7a2f', deep: '#b3200f', square: '🟧', blurb: 'Seriously obscure' },
  { id: 'core', name: 'CORE', min: 0, max: 0, color: '#ffd24a', deep: '#ff4d1a', square: '🟨', blurb: 'Legendary obscurity' },
];

export function tierFor(count: number): Tier {
  for (let i = 0; i < TIERS.length - 1; i++) if (count >= TIERS[i].min) return TIERS[i];
  return TIERS[TIERS.length - 1];
}

/** Saved rounds from round 1 used older tier names; map them onto the new layers. */
const LEGACY: Record<string, TierId> = { herd: 'surface', niche: 'bedrock', rare: 'cavern', outlier: 'magma', unicorn: 'core' };
export function tierById(id: string | null | undefined): Tier | null {
  if (!id) return null;
  const want = LEGACY[id] ?? id;
  return TIERS.find((t) => t.id === want) ?? null;
}

export const UNICORN_POINTS = 150;
export const MAX_POINTS = UNICORN_POINTS;

/** Points for an answer given by `count` of the 1000-person panel. Log scale, 5..100, core 150. */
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
  /** Not said by the panel: `count` is an obscurity estimate, not a panel count. */
  tail?: boolean;
  /** Learned from a player's answer and checked against the encyclopedia. */
  learned?: boolean;
}

// ---------------------------------------------------------------- obscurity of unsaid answers
//
// Answers the panel never gave are not automatically CORE: "battle of hastings" is unsaid but
// famous. Their obscurity comes from how many Wikipedia language editions cover the thing
// (tools/fame.mjs writes src/data/fame.ts). The estimate is "how many in 1000 would say it":
//   200+ languages → 40 (BEDROCK) · 150+ → 20 (CAVERN) · 100+ → 10 · 80+ → 6 (CRYSTAL) · 40+ → 4 (CRYSTAL) · 15+ → 2 (MAGMA) · 6+ → 1 (MAGMA)
//   an article in fewer than 6 languages → 0 (CORE: truly obscure)
//   no clear article (phrases, ambiguous names) → 1 (MAGMA)
export const DEFAULT_TAIL = 1;
/** Pages that aren't one clear article: disambiguation and set-index pages, surname lists,
 *  "List of" pages. Their few languages say nothing about how obscure the answer is. */
export const isNotArticle = (title: string, desc: string) =>
  /^list of /i.test(title) ||
  /^(list|index) of |topics referred to by the same term|with the same (common )?name|surname list|disambiguation/i.test(desc);
export function estimateFromLangs(langs: number | null): number {
  if (langs == null) return DEFAULT_TAIL;
  // world-famous names are common answers even when the panel missed them (Einstein as an
  // inventor, 237 languages, used to score CRYSTAL above the panel's Tesla)
  if (langs >= 200) return 40; // BEDROCK
  if (langs >= 150) return 20; // CAVERN
  if (langs >= 100) return 10; // CRYSTAL, the common end
  if (langs >= 80) return 6;
  if (langs >= 40) return 4;
  if (langs >= 15) return 2;
  if (langs >= 6) return 1;
  return 0;
}

let fameTable: Record<string, string> = {};
const fameParsed = new Map<string, Map<string, number>>();
/** Install the generated fame table: { promptId: "key:est,key:est" } (only non-default ones). */
export function setFame(t: Record<string, string>) {
  fameTable = t;
  fameParsed.clear();
  cache.clear();
}
function fameFor(id: string): Map<string, number> {
  let m = fameParsed.get(id);
  if (!m) {
    m = new Map();
    for (const pair of (fameTable[id] ?? '').split(',')) {
      const i = pair.lastIndexOf(':');
      if (i > 0) m.set(pair.slice(0, i), Number(pair.slice(i + 1)));
    }
    fameParsed.set(id, m);
  }
  return m;
}

export interface Prompt {
  def: PromptDef;
  entries: Entry[];
  byKey: Map<string, Entry>;
  /** Panel answers, most common first (for the "what the panel said" bars). */
  top: Entry[];
  total: number;
  /** The prompt's own noun ("bread" in "Name a type of bread"): optional in answers. */
  heads: string[];
}

/** The noun a prompt asks for, plus its singular: "Name a famous battle" → battle. */
export function headNouns(text: string): string[] {
  // "Name a sauce or condiment" asks for both nouns
  const lasts = clean(text).split(' or ').map((side) => side.split(' ').pop() ?? '');
  return [...new Set(lasts.filter((w) => w.length >= 3).reverse().flatMap(keyVariants))];
}

/** An answer without the prompt's noun: "vienna bread" → vienna, "battle of hastings" → hastings. */
function withoutHead(name: string, heads: string[]): string | null {
  const w = clean(name).split(' ');
  if (w.length < 2) return null;
  let rest: string[] | null = null;
  if (heads.includes(w[w.length - 1])) rest = w.slice(0, -1);
  else if (w.length > 2 && heads.includes(w[0]) && w[1] === 'of') rest = w.slice(2);
  const k = rest ? keyOf(rest.join(' ')) : '';
  return k.length >= 3 ? k : null;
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
  const fame = fameFor(def.id);
  const tail = parseList(def.tail, false).map((e) => ({ ...e, tail: true, count: fame.get(e.keys[0]) ?? DEFAULT_TAIL }));
  for (const e of [...parseList(def.answers, true), ...tail]) {
    const owner = e.keys.map((k) => byKey.get(k)).find(Boolean);
    if (owner && e.tail) {
      for (const k of e.keys) if (!byKey.has(k)) (byKey.set(k, owner), owner.keys.push(k));
      continue;
    }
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
  // Last, and only where nothing else claims it: the answer without the prompt's noun.
  const heads = headNouns(def.text);
  for (const e of entries) {
    const k = withoutHead(e.display, heads);
    if (k && !byKey.has(k)) byKey.set(k, e);
  }
  const top = entries.filter((e) => !e.tail && e.count > 0).sort((a, b) => b.count - a.count);
  const total = top.reduce((s, e) => s + e.count, 0) || PANEL;
  const p: Prompt = { def, entries, byKey, top, total, heads };
  cache.set(def.id, p);
  for (const l of learnedFor(def.id)) addLearned(p, l.display, l.est, l.typed ? [l.typed] : []);
  return p;
}

// ---------------------------------------------------------------- learned answers
// Answers players typed that were not on the list but checked out against the encyclopedia.
// The store (src/core/learn.ts) persists them; compile() folds them back in.
let learnedFor: (id: string) => { display: string; est: number; typed?: string }[] = () => [];
export function setLearnedSource(f: typeof learnedFor) {
  learnedFor = f;
}

/** Add a verified new answer to a compiled prompt. Returns its entry. */
export function addLearned(p: Prompt, display: string, est: number, aliases: string[] = []): Entry {
  const keys = [...new Set([display, ...aliases].map(keyOf).filter(Boolean))];
  const have = keys.map((k) => p.byKey.get(k)).find(Boolean);
  if (have) {
    for (const k of keys) if (!p.byKey.has(k)) p.byKey.set(k, have);
    return have;
  }
  const e: Entry = { display: clean(display), count: est, keys, tail: true, learned: true };
  p.entries.push(e);
  for (const k of keys) for (const v of keyVariants(k)) if (!p.byKey.has(v)) p.byKey.set(v, e);
  const bare = withoutHead(display, p.heads ?? []);
  if (bare && !p.byKey.has(bare)) p.byKey.set(bare, e);
  return e;
}

/** Points range of a tier, as text: "+80–90", or "+150" for CORE. */
export function tierPointsText(t: Tier): string {
  if (t.id === 'core') return `+${UNICORN_POINTS}`;
  const lo = pointsFor(Math.min(t.max, PANEL)), hi = pointsFor(t.min);
  return lo === hi ? `+${hi}` : `+${lo}–${hi}`;
}

/** Example answers for each tier (for "what was worth what"), rarest tiers padded from the tail. */
export function examplesByTier(p: Prompt, per = 3): { tier: Tier; items: { display: string; points: number }[] }[] {
  const scored = p.entries.map((e) => {
    const count = e.tail ? e.count : Math.round((e.count / p.total) * PANEL);
    return { e, count, tier: tierFor(count), points: pointsFor(count) };
  });
  return TIERS.map((t) => {
    const inTier = scored.filter((s) => s.tier === t);
    // common tiers: the best-known first; rare tiers: a spread so it's not always the same three
    inTier.sort((a, b) => b.count - a.count || a.e.display.localeCompare(b.e.display));
    const step = Math.max(1, Math.floor(inTier.length / per));
    const pick = t.id === 'surface' || t.id === 'bedrock' ? inTier.slice(0, per) : Array.from({ length: Math.min(per, inTier.length) }, (_, i) => inTier[i * step]);
    return { tier: t, items: pick.map((s) => ({ display: s.e.display, points: s.points })) };
  });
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

/** Exact judging (case, plurals, accents, aliases forgiven). `fuzzy` also accepts near-misses. */
export function judge(prompt: Prompt, typed: string, opts: { fuzzy?: boolean } = {}): Verdict {
  const t = typed.trim();
  if (!t) return { kind: 'empty' };
  if (t.length > 48) return { kind: 'invalid', typed: t, reason: 'Too long' };
  const k = keyOf(t);
  if (!k) return { kind: 'invalid', typed: t, reason: 'Not a word' };

  let entry: Entry | undefined;
  for (const v of keyVariants(t)) {
    entry = prompt.byKey.get(v);
    if (entry) break;
  }
  // "kulich bread" for kulich: the typed answer may carry the prompt's noun
  if (!entry) {
    const bare = withoutHead(t, prompt.heads);
    if (bare) entry = prompt.byKey.get(bare);
  }
  // numbers are fine when they are real answers ("2048"), otherwise they are not a word
  if (!entry && !/[a-z]/.test(k)) return { kind: 'invalid', typed: t, reason: 'Not a word' };
  let fuzzy = false;
  if (!entry && opts.fuzzy) {
    entry = suggest(prompt, t) ?? undefined;
    fuzzy = !!entry;
  }
  if (!entry) return { kind: 'invalid', typed: t, reason: 'Not on our list' };
  return verdictFor(prompt, entry, t, fuzzy);
}

export function verdictFor(prompt: Prompt, entry: Entry, typed: string, fuzzy = false): Extract<Verdict, { kind: 'valid' }> {
  // panel answers are scaled to exactly PANEL people; tail/learned counts are already per PANEL
  const count = entry.tail ? entry.count : Math.round((entry.count / prompt.total) * PANEL);
  return { kind: 'valid', typed, entry, count, share: count / PANEL, tier: tierFor(count), points: pointsFor(count), fuzzy };
}

/** How far a misspelling may be from a real answer and still get a "did you mean". */
export function suggestAllowance(len: number): number {
  if (len <= 3) return 0;
  if (len === 4) return 1;
  if (len <= 6) return 2;
  if (len <= 10) return 3;
  return Math.floor(len * 0.3);
}

/**
 * Closest real answer to a misspelled one ("turkis" → turkish, "sikhimese" → sikkimese), or null.
 * Only near-misses: the whole word is compared (not a prefix), so it never hands out answers for
 * half-typed words. Ties go to the answer more people gave.
 */
export function suggest(prompt: Prompt, typed: string): Entry | null {
  const variants = keyVariants(typed);
  const k = variants[0];
  if (!k) return null;
  for (const v of variants) {
    const e = prompt.byKey.get(v);
    if (e) return e;
  }
  const max = suggestAllowance(k.length);
  if (!max) return null;
  let best: Entry | null = null;
  let bestD = max + 1;
  for (const [key, e] of prompt.byKey) {
    if (key.length <= 3) continue;
    const d = Math.min(...variants.map((v) => editDistance(v, key, max)));
    if (d > max) continue;
    // bigger corrections must at least start with the same letter
    if (d >= 2 && key[0] !== k[0]) continue;
    // a correction may not change more than ~40% of the shorter word
    if (d > Math.max(1, Math.floor(Math.min(k.length, key.length) * 0.4))) continue;
    if (d < bestD || (d === bestD && best && e.count > best.count)) {
      best = e;
      bestD = d;
    }
  }
  return best;
}
