# How OUTLIER judges rarity

The goal is the **most obscure valid answer**, not just "something nobody else said".

## 1. Is the answer valid?
**Answer lists per prompt** (`src/data/prompts_*.ts`, 210+ prompts)
- `answers`: what an imagined panel of 1,000 people said, with counts (fruit: apple 190, banana 160 …
  fading to 1-3).
- `tail`: valid answers nobody on the panel gave: thousands per category, real and well-known
  fictional ones ("Name a rodent" accepts skaven).
- Aliases group real synonyms (`aubergine|eggplant`, `buddhas hand|fingered citron`).

**Normalising** (`clean`, `keyOf`, `keyVariants` in `src/core/rarity.ts`): lower-case, strip
accents, `&` → and, drop apostrophes and punctuation, drop a leading "a / an / the / some", remove
spaces, and treat plurals (`-s`, `-es`, `-ies→y`) as the same word.

**Did you mean** (`suggest`): a near-miss is not silently accepted. The first Enter fills in the
closest real answer ("turkis" → Turkish); the second Enter sends it. Whole words only, the first
letter must match for bigger fixes, and short words are never fuzzed.

**Not on the list? The game checks Wikipedia** (`src/core/learn.ts`). It looks up the typed answer on
English Wikipedia (following redirects). It counts if the article exists, is not a disambiguation
page, and its description matches the prompt's topic: the prompt's own noun ("fish") or two of the
topic words learned from that prompt's other answers. Accepted answers are **learned**: saved on
this device (`outlier.learned.v1`) and used from then on, marked NEW. In multiplayer the host checks.
"Sarcastic fringehead" for "Name a fish" passes; "Toyota Corolla" and "Eiffel Tower" don't.

## 2. How obscure is it?
**Panel answers**: share of the 1,000-person panel.

**Unsaid answers** (tail, learned): rated by how widely known the thing is, measured as the number of
Wikipedia language editions that cover it (`tools/fame.ts` → `public/data/fame.json`):

| Wikipedia languages | Rated as (of 1,000) | Tier |
| --- | --- | --- |
| 80+ | 6 | CRYSTAL |
| 40-79 | 4 | CRYSTAL |
| 15-39 | 2 | MAGMA |
| 6-14 | 1 | MAGMA |
| no clear article | 1 | MAGMA |
| fewer than 6 | 0 | **CORE** |

So "Battle of Hastings" (famous, unsaid by the panel) is a CRYSTAL, and only something almost nobody
knows reaches the CORE. Run `npm run fame` after adding answers; it caches lookups in
`tools/cache/` so re-runs only ask about new ones.

## 3. Points
`points = round(100 × (1 − log10(count + 1) / 3))`, clamped 5..100; a rating of 0 scores 150.
The log scale makes going from 200 → 20 people worth about as much as 20 → 2.

| Tier | Count (of 1,000) | Points |
| --- | --- | --- |
| SURFACE | 120+ | 5-31 |
| BEDROCK | 40-119 | 31-46 |
| CAVERN | 12-39 | 47-63 |
| CRYSTAL | 4-11 | 64-77 |
| MAGMA | 1-3 | 80-90 |
| CORE | 0 | 150 |

After every answer the game shows **what was worth what**: example answers for each depth on that
prompt, with their points, next to the panel's top answers.

## Next: live counts (needs a backend, ask the owner first)
Learned answers live on each device for now. A small shared store would let every player's learned
answers and real counts flow back into the lists: `share = (seed + live) / (1000 + liveTotal)`.

## Checks
`npm test` proves every listed answer judges back to itself, counts sum to ~1,000, aliases resolve,
plurals and typos match, junk is rejected, unsaid answers are not automatically CORE, learned answers
judge back, and points never rise as the count rises. `tools/check-prompts.ts <file>` checks one new
data file the same way.
