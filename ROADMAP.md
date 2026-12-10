# OUTLIER roadmap

Original rare-answer word game. Owner asked (10 Dec 2026, via Jarvis) for a game in the genre of a
rare-answer trivia game, "really really good looking", with juicy animations everywhere; it must not
copy any existing game's name, theme, art, layout or sounds.

## Round 1: MVP (10 Dec 2026), done
- [x] Project, git, Vite + TypeScript, one-command run (`npm run dev`)
- [x] Rarity engine: seeded 1,000-person panel per prompt, normalising, plurals, typo allowance, tests
- [x] 40 prompts, ~8,500 valid answers
- [x] Daily set of 5 (same for everyone, seeded by date), resume mid-set, practice mode
- [x] Round: prompt card, 20 s timer (30 s / relaxed in settings), retry on invalid answers
- [x] Reveal show: panel scan → tier ladder climbs → matching blobs light up → stamp slam, escalating
      by tier (ring, flash, shake, confetti; unicorn: rainbow Oddo + confetti cannons + music duck)
- [x] Results: score count-up, Odd-o-meter gauge, rank, per-prompt rows, share text, next-set clock
- [x] Title screen, How to play, Settings (3 volume sliders, timer, reduce motion, reset)
- [x] Procedural sounds + music loop, licence list
- [x] Checked in the browser at desktop and phone width

## Next (proposed to the owner)
- [ ] Party mode: room codes, 2-8 players, live counts within the room (needs a small server; ask first)
- [ ] Themed packs (e.g. Food, Animals, Movies, Kids) chosen from the title screen
- [ ] Live counts from real players blended into the seed panel (see RARITY.md)
- [ ] More prompts (40 → 150+) so daily sets don't repeat for months
- [ ] Owner A/B: 2-3 music loops and stamp sounds to pick from
- [ ] Gamepad / full keyboard focus ring pass, share image card

## Downloads
None. All libraries come from npm (see LICENSES.md); all audio is generated locally.
