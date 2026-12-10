// Rate how obscure every unsaid ("tail") answer is, and learn each prompt's topic words.
// Run: npm run fame   (node --experimental-strip-types tools/fame.ts)
//
// For each answer it asks English Wikipedia for the article (following redirects), then Wikidata
// for how many language editions cover it. Few languages = obscure. Results are cached in
// tools/cache/fame-cache.json, so a re-run only asks about new answers.
// Output: public/data/fame.json = { fame: { promptId: "key:est,..." }, kw: { promptId: [...] } }
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { ALL_PROMPTS } from '../src/data/index.ts';
import { compile, DEFAULT_TAIL, estimateFromLangs, isNotArticle, keyOf } from '../src/core/rarity.ts';

const UA = 'OUTLIER-game-data-builder/0.1 (offline word list rating)';
const CACHE = 'tools/cache/fame-cache.json';
type Hit = { t: string | null; q?: string; d?: string; dis?: boolean; l?: number | null };
const cache: Record<string, Hit> = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};
const save = () => (mkdirSync('tools/cache', { recursive: true }), writeFileSync(CACHE, JSON.stringify(cache)));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// One request at a time with a gap, as Wikimedia asks; back off on 429/5xx; skip after 8 tries.
async function get(url: string): Promise<any> {
  for (let i = 0; i < 8; i++) {
    await sleep(120);
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA } });
      if (r.status === 429 || r.status >= 500) {
        const ra = Number(r.headers.get('retry-after')) || 0;
        await sleep(Math.max(ra * 1000, 4000 * (i + 1)));
        continue;
      }
      const j = await r.json();
      if (j.error?.code === 'maxlag') {
        await sleep(5000);
        continue;
      }
      return j;
    } catch {
      await sleep(3000 * (i + 1));
    }
  }
  console.log('  gave up on one batch');
  return {};
}
async function pool<T>(items: T[], n: number, f: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) await f(items[i++]); }));
}
const chunks = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const titleCase = (s: string) =>
  s.replace(/\b([a-z])([a-z]*)/g, (m, a, b, i) => (i > 0 && /^(of|the|and|in|on|de|du|la|le|von|van|da|di|a|an|at|to|for)$/.test(m) ? m : a.toUpperCase() + b));

/** Look up English Wikipedia titles: fills cache[name] for each. */
async function lookup(names: string[], variant: (s: string) => string) {
  let done = 0;
  await pool(chunks(names, 50), 1, async (batch) => {
    const asked = batch.map(variant);
    const u = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&maxlag=5' +
      '&prop=pageprops|description&ppprop=wikibase_item|disambiguation&titles=' + encodeURIComponent(asked.join('|'));
    const j = await get(u);
    const map = new Map<string, string>();
    for (const n of j.query?.normalized ?? []) map.set(n.from, n.to);
    const red = new Map<string, string>();
    for (const r of j.query?.redirects ?? []) red.set(r.from, r.to);
    const pages = new Map<string, any>();
    for (const p of j.query?.pages ?? []) pages.set(p.title, p);
    batch.forEach((name, i) => {
      let t = asked[i];
      t = map.get(t) ?? t;
      t = red.get(t) ?? t;
      const p = pages.get(t);
      if (!p || p.missing || p.invalid) {
        if (!cache[name]) cache[name] = { t: null };
        return;
      }
      cache[name] = { t: p.title, q: p.pageprops?.wikibase_item, d: p.description ?? '', dis: 'disambiguation' in (p.pageprops ?? {}) };
    });
    done += batch.length;
    if (done % 2000 < 50) console.log(`  titles ${done}/${names.length}`), save();
  });
}

const NOT_LANG = /^(commons|species|meta|mediawiki|wikidata|sources|wikimania|outreach|foundation|incubator|wikifunctions|test|test2)wiki$/;
async function sitelinks(names: string[]) {
  const byQ = new Map<string, string[]>();
  for (const n of names) {
    const q = cache[n]?.q;
    if (q && cache[n].l === undefined) byQ.set(q, [...(byQ.get(q) ?? []), n]);
  }
  const qs = [...byQ.keys()];
  let done = 0;
  await pool(chunks(qs, 50), 1, async (batch) => {
    const j = await get('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=sitelinks&maxlag=5&ids=' + batch.join('|'));
    for (const q of batch) {
      const links = Object.keys(j.entities?.[q]?.sitelinks ?? {}).filter((k) => /^[a-z_]+wiki$/.test(k) && !NOT_LANG.test(k));
      for (const n of byQ.get(q)!) cache[n].l = links.length;
    }
    done += batch.length;
    if (done % 2000 < 50) console.log(`  languages ${done}/${qs.length}`), save();
  });
}

// ---------------------------------------------------------------- gather names
const prompts = ALL_PROMPTS.map(compile);
const names = new Set<string>();
for (const p of prompts) for (const e of p.entries) names.add(e.display);
const all = [...names];
const fresh = all.filter((n) => !(n in cache));
console.log(`${all.length} answers, ${fresh.length} not in cache`);
await lookup(fresh, (s) => s);
const missed = fresh.filter((n) => !cache[n]?.t);
console.log(`retrying ${missed.length} as Title Case`);
await lookup(missed, titleCase);
save();
await sitelinks(all);
save();

// ---------------------------------------------------------------- fame + topic words
const STOP = new Set('the and for with from that this which were was are its into also has have had one two by of in on at to an a as or is be not but other some any all used use known name famous type kind form made make series first'.split(' '));
const words = (s: string) => (s.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !STOP.has(w));
const descOf = (n: string) => (cache[n]?.t && !cache[n].dis && !isNotArticle(cache[n].t!, cache[n].d ?? '') ? cache[n].d ?? '' : '');

const globalDf = new Map<string, number>();
const perPrompt = prompts.map((p) => {
  const df = new Map<string, number>();
  let n = 0;
  for (const e of p.entries) {
    const ws = new Set(words(descOf(e.display)));
    if (!ws.size) continue;
    n++;
    for (const w of ws) df.set(w, (df.get(w) ?? 0) + 1);
  }
  for (const w of df.keys()) globalDf.set(w, (globalDf.get(w) ?? 0) + 1);
  return { p, df, n };
});

const out: { fame: Record<string, string>; kw: Record<string, string[]>; noun: Record<string, string[]> } = { fame: {}, kw: {}, noun: {} };
const tally = [0, 0, 0, 0, 0, 0, 0];
let resolved = 0, tails = 0;
for (const { p, df, n } of perPrompt) {
  const pairs: string[] = [];
  for (const e of p.entries) {
    if (!e.tail) continue;
    tails++;
    const h = cache[e.display];
    const langs = h?.t && !h.dis && !isNotArticle(h.t, h.d ?? '') ? h.l ?? null : null;
    if (langs != null) resolved++;
    const est = estimateFromLangs(langs);
    tally[est]++;
    if (est !== DEFAULT_TAIL) pairs.push(keyOf(e.display) + ':' + est);
  }
  out.fame[p.def.id] = pairs.join(',');
  // topic words: common in this prompt's descriptions, rare in other prompts'
  const kw = [...df.entries()]
    .filter(([, c]) => c >= Math.max(3, n * 0.04))
    .map(([w, c]) => ({ w, s: (c / n) * Math.log(prompts.length / (globalDf.get(w) ?? 1)) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 30)
    .map((x) => x.w);
  out.kw[p.def.id] = kw;
  out.noun[p.def.id] = words(p.def.text.replace(/^name\s+(a|an|the|some)?\s*/i, ''));
}
mkdirSync('public/data', { recursive: true });
writeFileSync('public/data/fame.json', JSON.stringify(out));
console.log(`tail answers ${tails}, with a Wikipedia article ${resolved}`);
console.log(`estimates: CORE(0) ${tally[0]}  MAGMA(1) ${tally[1]}  MAGMA(2) ${tally[2]}  CRYSTAL(4) ${tally[4]}  CRYSTAL(6) ${tally[6]}`);
console.log('wrote public/data/fame.json');
