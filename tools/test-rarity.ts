// Rarity engine + dataset checks. Run: npm test
import { ALL_PROMPTS } from '../src/data/index.ts';
import { addLearned, compile, estimateFromLangs, examplesByTier, judge, keyOf, pointsFor, setFame, suggest, tierFor } from '../src/core/rarity.ts';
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

// obscurity of unsaid answers: never CORE by default, CORE only when barely covered anywhere
ok(estimateFromLangs(null) === 1 && estimateFromLangs(3) === 0 && estimateFromLangs(10) === 1, 'fame: none/few/some');
ok(estimateFromLangs(20) === 2 && estimateFromLangs(50) === 4 && estimateFromLangs(85) === 6, 'fame: wider = commoner');
// world-famous names are common answers, never a rare find (Einstein as an inventor)
ok(estimateFromLangs(120) === 10 && estimateFromLangs(150) === 20 && estimateFromLangs(237) === 40, 'fame: world-famous = common');
{
  const tailOnly = fruit.entries.find((e) => e.tail)!;
  const v = valid(fruit, tailOnly.display)!;
  ok(v.tier.id === 'magma', `unrated unsaid answer is MAGMA, not CORE (${tailOnly.display} → ${v.tier.id})`);
  const k = keyOf(tailOnly.display);
  setFame({ [fruit.def.id]: `${k}:0` });
  const f2 = compile(ALL_PROMPTS.find((d) => d.id === fruit.def.id)!);
  ok(valid(f2, tailOnly.display)?.tier.id === 'core', 'fame 0 makes it CORE');
  setFame({ [fruit.def.id]: `${k}:6` });
  const f3 = compile(ALL_PROMPTS.find((d) => d.id === fruit.def.id)!);
  ok(valid(f3, tailOnly.display)?.tier.id === 'crystal', 'famous unsaid answer is only CRYSTAL');
  // learned answers join the list and judge back
  ok(judge(f3, 'zzfruitonia').kind === 'invalid', 'unknown before learning');
  addLearned(f3, 'Zzfruitonia', 0, ['zz fruit']);
  ok(valid(f3, 'zzfruitonia')?.tier.id === 'core' && valid(f3, 'zz fruit')?.entry.learned === true, 'learned answer counts');
  const ex = examplesByTier(f3, 3);
  ok(ex.length === 6 && ex[0].items.length >= 1 && ex[0].tier.id === 'surface' && ex[5].items.some((x) => x.display === 'zzfruitonia'), 'worth-what examples per tier');
  setFame({});
}

const entries = ALL_PROMPTS.reduce((s, d) => s + compile(d).entries.length, 0);
console.log(`${ALL_PROMPTS.length} prompts, ${entries} valid answers. ${fails ? fails + ' FAILED' : 'all checks passed'}`);
process.exit(fails ? 1 : 0);
