# How OUTLIER judges rarity

## The problem
A rare-answer game lives or dies on two questions: **is this answer valid?** and **how rare is it?**
With no players yet there are no real counts, and a free-text box invites typos, plurals and synonyms.

## MVP answer: a seeded panel + strict, forgiving matching

**1. Seeded frequency table per prompt** (`src/data/prompts_*.ts`)
Each prompt was "asked" to an imagined panel of 1,000 people:
- `answers`: 30-50 answers with counts (fruit: apple ~200, banana ~170 ... fading to 1-3).
- `tail`: 80-250 answers that are valid but nobody on the panel gave. These are the UNICORNs.
- Aliases group real synonyms (`aubergine|eggplant`, `usa|united states|america`).

**2. Normalising** (`clean`, `keyOf`, `keyVariants` in `src/core/rarity.ts`)
Lower-case, strip accents, `&` → and, drop apostrophes and punctuation, drop a leading
"a / an / the / some", remove spaces ("Ice-Cream" = "icecream"). Plurals: both the data and the typed
answer get variant keys with `-s`, `-es`, `-ies→y` stripped, so either side may be plural.

**3. Matching**
Exact key first, then a typo allowance by length (Damerau / OSA edit distance): 0 for ≤4 letters,
1 for 5-7, 2 for 8+. Short words are never fuzzed (so "cat" can't become "bat"). Ties go to the more
common answer. The result card shows "you typed …" whenever the match wasn't exact.

**4. Validity**
Closed world: an answer must be in `answers` or `tail` (after normalising and typo allowance).
Anything else is "Not on our list": the input shakes and the player can try again until time runs
out. Also rejected: blank, no letters, over 48 characters.

**5. Scoring**
`points = round(100 × (1 − log10(count + 1) / 3))`, clamped 5..100; a count of 0 scores 150.
The log scale makes going from 200 → 20 people worth about as much as 20 → 2.

| Tier | Panel count (of 1,000) | Points |
| --- | --- | --- |
| HERD | 100+ | 5-33 |
| NICHE | 30-99 | 33-50 |
| RARE | 8-29 | 51-68 |
| OUTLIER | 1-7 | 70-90 |
| UNICORN | 0 | 150 |

## Next: live counts (needs a backend, ask the owner first)
Once players exist, store each validated canonical answer per prompt per day and blend:
`share = (seed + live) / (1000 + liveTotal)`, with the seed weight shrinking as live answers pass
~2,000 so the panel becomes real players. Unknown answers that many players type become a review
queue for adding to `tail` (never auto-accepted, to keep junk out).

## Checks
`npm test` proves every listed answer judges back to itself, counts sum to ~1,000, aliases resolve,
plurals and typos match, junk is rejected, and points never rise as the count rises.
