// Rarity engine + dataset checks. Run: npm test
import { ALL_PROMPTS } from '../src/data/index.ts';
import { compile, judge, keyOf, pointsFor, suggest, tierFor } from '../src/core/rarity.ts';
import * as lucide from 'lucide';

let fails = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) {
    fails++;
    console.log('FAIL', msg);
  }
};
const P = (id: string) => {
  const d = ALL_PROMPTS.find((p) => p.id.includes(id));
  if (!d) throw new Error('no prompt ' + id);
  return compile(d);
};
const valid = (p: ReturnType<typeof P>, s: string) => {
  const v = judge(p, s);
  return v.kind === 'valid' ? v : null;
};

// dataset shape
const ids = new Set<string>();
for (const d of ALL_PROMPTS) {
  ok(!ids.has(d.id), `duplicate id ${d.id}`);
  ids.add(d.id);
  const p = compile(d);
  ok(p.top.length >= 25, `${d.id}: only ${p.top.length} counted answers`);
  ok(p.total >= 900 && p.total <= 1100, `${d.id}: counts sum ${p.total}`);
  // every listed name must judge back to its own entry
  for (const e of p.entries) {
    const v = judge(p, e.display);
    ok(v.kind === 'valid' && v.entry === e, `${d.id}: "${e.display}" judges to ${v.kind === 'valid' ? v.entry.display : v.kind}`);
  }
}

// normalising
ok(keyOf('  The Ice-Cream!! ') === 'icecream', 'keyOf strips article/punct/space');
ok(keyOf('Crème Brûlée') === 'cremebrulee', 'keyOf strips accents');

// matching
const fruit = P('fruit');
ok(valid(fruit, 'Apples')?.entry.display === 'apple', 'plural apples → apple');
ok(judge(fruit, 'banan').kind === 'invalid', 'typos are not silently accepted');
ok(suggest(fruit, 'banan')?.display === 'banana', 'did you mean: banan → banana');
ok(valid(fruit, 'banan')?.entry.display === undefined, 'exact judge only');
ok(valid(fruit, 'BANANA')?.entry.display === 'banana', 'case');
ok(suggest(fruit, 'strawbery')?.display === 'strawberry', 'did you mean: strawbery');
const lang = P('language');
ok(suggest(lang, 'turkis')?.display === 'turkish', 'did you mean: turkis → turkish');
ok(suggest(lang, 'sikhimese') !== null, 'did you mean: sikhimese → ' + suggest(lang, 'sikhimese')?.display);
ok(suggest(lang, 'tur') === null, 'no suggestions for half-typed words');
ok(suggest(fruit, 'qwerty') === null, 'no suggestion for junk');
ok(valid(fruit, 'raspberries')?.entry.display === 'raspberry', 'ies → y');
ok(judge(fruit, 'car').kind === 'invalid', 'car is not a fruit');
ok(judge(fruit, 'fruit').kind === 'invalid', 'the prompt word itself is not an answer');
ok(judge(fruit, '   ').kind === 'empty', 'blank is empty');
ok(judge(fruit, '12345').kind === 'invalid', 'digits are not a word');

const country = P('country');
ok(valid(country, 'USA')?.entry === valid(country, 'United States of America')?.entry, 'country aliases');

// scoring
ok(pointsFor(0) === 150 && tierFor(0).id === 'core', 'core');
ok(tierFor(1).id === 'magma' && tierFor(3).id === 'magma', 'magma band');
ok(tierFor(4).id === 'crystal' && tierFor(11).id === 'crystal', 'crystal band');
ok(tierFor(12).id === 'cavern' && tierFor(39).id === 'cavern', 'cavern band');
ok(tierFor(40).id === 'bedrock' && tierFor(119).id === 'bedrock', 'bedrock band');
ok(tierFor(120).id === 'surface' && tierFor(900).id === 'surface', 'surface band');
let prev = Infinity;
for (let c = 1; c <= 1000; c++) {
  const p = pointsFor(c);
  ok(p <= prev, `points never rise with count (${c})`);
  prev = p;
}

const entries = ALL_PROMPTS.reduce((s, d) => s + compile(d).entries.length, 0);
console.log(`${ALL_PROMPTS.length} prompts, ${entries} valid answers. ${fails ? fails + ' FAILED' : 'all checks passed'}`);
process.exit(fails ? 1 : 0);
