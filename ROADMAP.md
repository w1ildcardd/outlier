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

## Round 2 (owner, 10 Dec 2026, in progress)
Owner's words: "auto correct ... if i write sikhimese or turkis it should auto correct to the closest right
answer" / "did you mean "" and then you press enter again and it auto fills then u send through" /
"make it more obscure, add a lot of databases of answers" / "use gpt through my browser to make it look more
professional, add a mascot" / "change the tier rarities and their names" / "make the word like dive deep down
depending on the rarity and land like a whole cool animation and like it darkens or molten lava ... if you get a
good one" / "mainly single player for now, but i do want multiplayer lobbies too with like a code thing if you can
host that for free" / "a mode where whoever gets the rarest answer for that wins and also a hot potato mode" /
"larger for a full screen browser" / "less sloppy, more particles, animations, no normal emojis ... clean ui" /
"use the sfx and stuff and music from our library".
Not done on purpose: playing Krillion to copy its base (the game stays original).

- [x] Did-you-mean autocorrect (Enter fills the suggestion, Enter again sends). "quishe" → Quiche, "turkis" → Turkish, "ice creem" → Ice Cream; half-typed words get no hint.
- [x] Bigger, more obscure answer lists: 40 → 120 prompts, 8,480 → 26,138 accepted answers (sets C and D).
- [x] New tiers by depth: SURFACE 120+, BEDROCK 40-119, CAVERN 12-39, CRYSTAL 4-11, MAGMA 1-3, CORE 0 (150 pts). Old saves map onto them.
- [x] Dive reveal: the word plunges through rock layers, pauses at each boundary, cracks through, the screen darkens; MAGMA glows with embers, CORE blacks out then floods the screen with lava.
- [x] Particles: one canvas for dust, rock debris, sparks, crystal shards, embers, lava splash.
- [x] ChatGPT mascot: Oddo the cool wizard (hat, cape, molten-crystal staff), 4 poses swapped on reactions. Miner sheet kept in assets/art.
- [x] No emojis in the UI (Lucide icons for prompts, ranks, rows); full-screen two-column desktop layout; phone layout.
- [x] Library music + SFX from E:\EggEmpire\SoundLibrary (26 cues, 4.9 MB, gain per cue), credits in How to play and LICENSES.md. Measured, not heard.
- [x] Multiplayer rooms with 4-letter codes (PeerJS, browser to browser, free public matchmaking): Rarest Wins (clash = half points) and Hot Potato (shrinking fuse, 3 lives). Tested with two tabs: join, both modes, clash, timeouts, end screen.
- [ ] Hosting so friends can join from their own computers: needs the owner's pick and yes (GitHub Pages / itch.io / OpenGame).
- [ ] Owner listens to the library sounds and music.

## Next (proposed to the owner)
- [ ] Themed packs (e.g. Food, Animals, Movies, Kids) chosen from the title screen
- [ ] Live counts from real players blended into the seed panel (see RARITY.md)
- [ ] Owner A/B: 2-3 music loops and stamp sounds to pick from
- [ ] Gamepad / full keyboard focus ring pass, share image card

## Downloads
- npm: peerjs 1.5.5 (MIT). Other libraries: see LICENSES.md.
- Audio: copied from the owner's library (sources and licences in public/audio/lib/manifest.json).
- Art: Oddo sheets made in ChatGPT (owner's account), in assets/art.

## Round 4 (2026-12-10): painted world and an animated wizard
Owner: "make the backgrounds more better, use my chatgpt ... cleaner and more like in the style of the wizard and give the wizard spritesheet animations"
- [x] 7 painted backgrounds in the wizard's style (dusk sky with a wizard tower, topsoil, bedrock, cavern, crystal, magma, core), ~620 KB in all; CSS world stays as the fallback
- [x] Oddo sprite animations: idle loop, cheer, shock, sad (8 frames each, green-screen keyed, feet pinned) — `tools/slice_anim.py`
- [x] Soft seams between layers; layer names step aside when the result panels show
- [x] Fixed: points ranges showed "+5?31" (en dash lost to an ASCII write)
- [x] Phone: "Play with friends" no longer runs off screen
- [ ] Obscurity rating rerun over all 62k answers (running)
- [ ] GitHub Pages: owner signs in to GitHub in the Brave window the Claude extension uses

