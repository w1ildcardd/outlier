// Rarity engine + dataset checks. Run: npm test
import { ALL_PROMPTS } from '../src/data/index.ts';
import { compile, judge, keyOf, pointsFor, tierFor } from '../src/core/rarity.ts';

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
ok(valid(fruit, 'banan')?.entry.display === 'banana', 'typo banan → banana');
ok(valid(fruit, 'BANANA')?.entry.display === 'banana', 'case');
ok(valid(fruit, 'strawbery')?.entry.display === 'strawberry', 'typo strawbery');
ok(valid(fruit, 'raspberries')?.entry.display === 'raspberry', 'ies → y');
ok(judge(fruit, 'car').kind === 'invalid', 'car is not a fruit');
ok(judge(fruit, 'fruit').kind === 'invalid', 'the prompt word itself is not an answer');
ok(judge(fruit, '   ').kind === 'empty', 'blank is empty');
ok(judge(fruit, '12345').kind === 'invalid', 'digits are not a word');

const country = P('country');
ok(valid(country, 'USA')?.entry === valid(country, 'United States of America')?.entry, 'country aliases');

// scoring
ok(pointsFor(0) === 150 && tierFor(0).id === 'unicorn', 'unicorn');
ok(tierFor(1).id === 'outlier' && tierFor(7).id === 'outlier', 'outlier band');
ok(tierFor(8).id === 'rare' && tierFor(29).id === 'rare', 'rare band');
ok(tierFor(30).id === 'niche' && tierFor(99).id === 'niche', 'niche band');
ok(tierFor(100).id === 'herd', 'herd band');
let prev = Infinity;
for (let c = 1; c <= 1000; c++) {
  const p = pointsFor(c);
  ok(p <= prev, `points never rise with count (${c})`);
  prev = p;
}

const entries = ALL_PROMPTS.reduce((s, d) => s + compile(d).entries.length, 0);
console.log(`${ALL_PROMPTS.length} prompts, ${entries} valid answers. ${fails ? fails + ' FAILED' : 'all checks passed'}`);
process.exit(fails ? 1 : 0);
