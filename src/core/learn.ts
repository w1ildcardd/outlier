// Obscurity table + learning new answers.
//
// 1. loadFame(): fetches public/data/fame.json (made by `npm run fame`): how obscure each unsaid
//    answer is (from how many Wikipedia languages cover it) and each prompt's topic words.
// 2. checkUnknown(): when a player types something that is not on the list, ask Wikipedia.
//    If an article exists, isn't a disambiguation page, and its description matches the prompt's
//    topic, the answer is accepted, rated by its language count, and saved on this device.
import { ALL_PROMPTS } from '../data/index.ts';
import { addLearned, editDistance, estimateFromLangs, isNotArticle, keyOf, setFame, setLearnedSource, type Entry, type Prompt } from './rarity.ts';

type FameFile = { fame: Record<string, string>; kw: Record<string, string[]>; noun: Record<string, string[]> };
let kw: FameFile['kw'] = {};
let noun: FameFile['noun'] = {};

export async function loadFame(): Promise<boolean> {
  try {
    const r = await fetch(import.meta.env.BASE_URL + 'data/fame.json');
    const j = (await r.json()) as FameFile;
    // big.json: the generated Wikidata topics (tools/gen-big.mjs), loaded at runtime to keep the bundle small
    const big = await fetch(import.meta.env.BASE_URL + 'data/big.json').then((x) => x.json()).catch(() => null);
    if (big && !ALL_PROMPTS.some((p) => p.id === big.prompts[0]?.id)) ALL_PROMPTS.push(...big.prompts);
    setFame({ ...j.fame, ...big?.fame });
    kw = j.kw;
    noun = j.noun;
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- saved learned answers
const KEY = 'outlier.learned.v2';
type Learned = { display: string; est: number; typed: string; at: number };
function store(): Record<string, Learned[]> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
}
setLearnedSource((id) => store()[id] ?? []);
export function learnedList(): Record<string, Learned[]> {
  return store();
}
function remember(id: string, l: Learned) {
  const s = store();
  const list = (s[id] ??= []);
  if (!list.some((x) => keyOf(x.display) === keyOf(l.display))) list.push(l);
  localStorage.setItem(KEY, JSON.stringify(s));
}

// ---------------------------------------------------------------- the live check
export type Check =
  | { ok: true; entry: Entry; title: string; langs: number; why: string }
  | { ok: false; why: string };

const cacheChecks = new Map<string, Check>();
const titleCase = (s: string) => s.replace(/\b([a-z])([a-z]*)/g, (m, a, b, i) => (i > 0 && /^(of|the|and|in|on|de|la|le|von|van|da|a|an|at|to|for)$/.test(m) ? m : a.toUpperCase() + b));
const STEM = (w: string) => w.replace(/(ies|es|s)$/, '');
const FILLER = new Set('name the and for with from that this where who what which you your can thing things something famous type kind one some any most main popular known word'.split(' '));
/** Topic words straight from the prompt ("Name a fish" → fish), used until fame.json loads. */
const promptWords = (text: string) =>
  (text.toLowerCase().replace(/^name\s+(a|an|the|some)?\s*/, '').match(/[a-z]{3,}/g) ?? []).filter((w) => !FILLER.has(w));

const PROPS = '&prop=pageprops|description|extracts|langlinks&ppprop=disambiguation&exintro=1&explaintext=1&exsentences=2&lllimit=max';
const API = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1';
type Page = { title: string; dis: boolean; text: string; langs: number };
const toPage = (p: any): Page => ({
  title: p.title as string,
  dis: 'disambiguation' in (p.pageprops ?? {}) || isNotArticle(p.title, p.description ?? ''),
  text: `${p.description ?? ''} ${p.extract ?? ''}`.toLowerCase(),
  langs: (p.langlinks?.length ?? 0) + 1,
});
async function getJson(u: string) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 4500);
  try {
    return await (await fetch(u, { signal: ctl.signal })).json();
  } finally {
    clearTimeout(t);
  }
}
async function wiki(title: string): Promise<Page | null> {
  const j = await getJson(API + PROPS + '&titles=' + encodeURIComponent(title));
  const p = j.query?.pages?.[0];
  return !p || p.missing || p.invalid ? null : toPage(p);
}
/** No exact title (e.g. a missing accent: "kremsnita" → Kremšnita): search, keep a near-identical title only. */
async function wikiSearch(typed: string): Promise<Page | null> {
  const j = await getJson(API + PROPS + '&generator=search&gsrlimit=4&gsrsearch=' + encodeURIComponent(typed));
  const want = keyOf(typed);
  const pages = ((j.query?.pages ?? []) as any[]).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  for (const p of pages) {
    const got = keyOf(p.title.replace(/\s*\(.*\)$/, ''));
    if (got && editDistance(got, want, 2) <= Math.max(1, Math.floor(want.length * 0.2))) return toPage(p);
  }
  return null;
}

// words nearly any article uses: they prove nothing ("Jerusalem" passed as a WoW boss on "world")
const VAGUE = new Set(['world', 'game', 'series', 'character', 'name', 'part', 'time'].map(STEM));
// a prompt about one franchise only takes pages that name it
const FRANCHISE = /warcraft|league of legends|arcane|runeterra|naruto|one piece|dragon ball|jujutsu kaisen|demon slayer|attack on titan|my hero academia|pok[eé]mon|ghibli/gi;

/** Does this article make the typed answer a member of the prompt's category? Learns it if so. */
function judgePage(prompt: Prompt, typed: string, page: Page | null): Check {
  if (!page) return { ok: false, why: 'no article' };
  if (page.dis) return { ok: false, why: 'ambiguous' };
  const words = new Set((page.text.match(/[a-z]{3,}/g) ?? []).map(STEM));
  const asked = prompt.def.text.toLowerCase().match(FRANCHISE);
  if (asked && !asked.some((f) => page.text.includes(f))) return { ok: false, why: 'off topic' };
  const topic = (kw[prompt.def.id] ?? []).map(STEM).filter((w) => !VAGUE.has(w));
  const nouns = (noun[prompt.def.id] ?? promptWords(prompt.def.text)).map(STEM).filter((w) => !VAGUE.has(w));
  const nounHit = nouns.some((w) => words.has(w));
  const hits = topic.filter((w) => words.has(w));
  if (!nounHit && hits.length < 2) return { ok: false, why: 'off topic' };
  const est = estimateFromLangs(page.langs);
  const entry = addLearned(prompt, page.title, est, [typed]);
  remember(prompt.def.id, { display: page.title, est, typed, at: Date.now() });
  return { ok: true, entry, title: page.title, langs: page.langs, why: nounHit ? 'topic' : hits.slice(0, 2).join('+') };
}

/** Is this unknown answer a real member of the prompt's category? Resolves within ~5 s. */
export async function checkUnknown(prompt: Prompt, typed: string): Promise<Check> {
  const k = prompt.def.id + '|' + keyOf(typed);
  const hit = cacheChecks.get(k);
  if (hit) return hit;
  const res = await (async (): Promise<Check> => {
    if (keyOf(typed).length < 3) return { ok: false, why: 'too short' };
    const t = typed.trim();
    let page = await wiki(t).catch(() => null);
    if (!page) page = await wiki(titleCase(t.toLowerCase())).catch(() => null);
    if (!page) page = await wikiSearch(t).catch(() => null);
    let res = judgePage(prompt, typed, page);
    // "vienna" is a city, "Vienna bread" the answer: retry with the prompt's own noun
    const head = prompt.heads[0];
    if (!res.ok && head && !keyOf(t).endsWith(head)) {
      const withHead = await wiki(`${t} ${head}`).catch(() => null);
      if (withHead) {
        const second = judgePage(prompt, typed, withHead);
        if (second.ok) res = second;
      }
    }
    return res;
  })();
  cacheChecks.set(k, res);
  return res;
}
