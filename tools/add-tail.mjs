// Add answers to prompt tails without duplicates.
// Run: node --experimental-strip-types tools/add-tail.mjs src/data/prompts_x.ts <additions.mjs>
// additions.mjs: export default { 'prompt-id': 'name|alias; name; ...', ... }
// Skips anything the prompt already accepts (using the engine's own keyVariants), names over
// 48 characters, and aliases that clash. Prints "+added (of offered)" per prompt.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const { keyVariants } = await import(new URL('../src/core/rarity.ts', import.meta.url).href);
const [, , dataFile, addFile] = process.argv;
if (!dataFile || !addFile) throw new Error('usage: add-tail.mjs <data.ts> <additions.mjs>');
const ADD = (await import(pathToFileURL(resolve(addFile)).href)).default;
let src = readFileSync(dataFile, 'utf8');
const nl = (t) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’`]/g, '')
    .replace(/[^a-z0-9 \-.&]+/g, ' ').replace(/\s+/g, ' ').trim();
for (const [id, add] of Object.entries(ADD)) {
  const i = src.search(new RegExp(`id: ['"]${id}['"]`)); // data files use either quote
  if (i < 0) { console.log('MISSING id', id); continue; }
  const am = /answers: (['"])((?:(?!\1).)*)\1/.exec(src.slice(i));
  const tm = /tail: (['"])((?:(?!\1).)*)\1/.exec(src.slice(i));
  const tIdx = i + tm.index, tLen = tm[0].length;
  const seen = new Set();
  const addKeys = (str) => { for (const e of str.split(';')) for (const a of e.split('|')) { const n = a.split('=')[0].trim(); if (n) keyVariants(n).forEach((k) => seen.add(k)); } };
  addKeys(am[2]); addKeys(tm[2]);
  const out = [];
  for (const e of add.split(';')) {
    const names = e.split('|').map(nl).filter(Boolean);
    if (!names.length || names[0].length > 48) continue;
    if (keyVariants(names[0]).some((k) => seen.has(k))) continue;
    const keep = [names[0]];
    keyVariants(names[0]).forEach((k) => seen.add(k));
    for (const a of names.slice(1)) {
      const v = keyVariants(a);
      if (a.length <= 48 && !v.some((k) => seen.has(k))) { keep.push(a); v.forEach((k) => seen.add(k)); }
    }
    out.push(keep.join('|'));
  }
  const q = tm[1];
  src = src.slice(0, tIdx) + `tail: ${q}${tm[2]}${tm[2] && out.length ? '; ' : ''}${out.join('; ')}${q}` + src.slice(tIdx + tLen);
  console.log(id, '+' + out.length, '(of ' + add.split(';').filter((s) => s.trim()).length + ')');
}
writeFileSync(dataFile, src);
