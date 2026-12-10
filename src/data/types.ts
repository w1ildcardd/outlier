// Seeded answer-frequency data for OUTLIER prompts.
//
// Every prompt was "asked" to an imagined panel of 1000 people. `answers` lists what they said,
// with how many said it. `tail` lists answers that are valid but nobody on the panel gave
// (these score the top tier, CORE). Anything in neither list is "not on the list".
//
// Compact string format (kept as strings so the data files stay small and easy to edit):
//   answers: "canonical=count|alias|alias; canonical=count; ..."
//   tail:    "canonical|alias; canonical; ..."
// - canonical: lower-case display form, e.g. "banana", "new york city".
// - aliases: other spellings / names that mean the same thing, e.g. "nyc|new york".
//   Plurals, case, accents, "the/a/an", punctuation and small typos are handled by code,
//   so don't list those as aliases.
// - counts in `answers` should add up to roughly 1000.
export interface PromptDef {
  id: string; // kebab-case, unique
  text: string; // the prompt as shown, e.g. "Name a fruit"
  cat: string; // category label: Food, Animals, Places, Stuff, People, Nature, Words, Pop, Body, Sport
  icon: string; // Lucide icon name in PascalCase, e.g. 'Apple', 'Globe' (no emojis in the UI)
  answers: string;
  tail: string;
}
