// Check one prompt data file before it joins the game.
// Run: node --experimental-strip-types tools/check-prompts.ts src/data/prompts_e.ts
// Uses the real engine (src/core/rarity.ts), so what passes here parses in the game.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import * as lucide from 'lucide';
import { compile, judge } from '../src/core/rarity.ts';
import { ALL_PROMPTS } from '../src/data/index.ts';
import type { PromptDef } from '../src/data/types.ts';

const file = process.argv[2];
if (!file) throw new Error('usage: check-prompts.ts <file>');
const mod = await import(pathToFileURL(resolve(file)).href);
const list = Object.values(mod).find(Array.isArray) as PromptDef[];
if (!list) throw new Error('no exported array in ' + file);

let fails = 0;
const fail = (m: string) => (fails++, console.log('FAIL', m));
const existing = new Set(ALL_PROMPTS.filter((p) => !list.includes(p)).map((p) => p.id));
const seen = new Set<string>();
let entries = 0;
for (const d of list) {
  if (existing.has(d.id) || seen.has(d.id)) fail(`duplicate id ${d.id}`);
  seen.add(d.id);
  if (!/^[a-z0-9-]+$/.test(d.id)) fail(`${d.id}: id must be kebab-case`);
  if (!(d.icon in lucide)) fail(`${d.id}: unknown Lucide icon ${d.icon}`);
  const p = compile(d);
  entries += p.entries.length;
  if (p.top.length < 25) fail(`${d.id}: only ${p.top.length} counted answers (need 25+)`);
  if (p.total < 900 || p.total > 1100) fail(`${d.id}: counts sum ${p.total} (need ~1000)`);
  for (const e of p.entries) {
    if (e.display.length > 48) fail(`${d.id}: "${e.display}" is over 48 characters`);
    const v = judge(p, e.display);
    if (v.kind !== 'valid' || v.entry !== e) fail(`${d.id}: "${e.display}" judges to ${v.kind === 'valid' ? v.entry.display : v.kind}`);
  }
}
console.log(`${list.length} prompts, ${entries} answers. ${fails ? fails + ' FAILED' : 'all checks passed'}`);
process.exit(fails ? 1 : 0);
