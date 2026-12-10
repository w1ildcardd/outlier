# Third-party libraries and assets

Everything shipped in the game build. Dev-only tools are listed at the end.

## Code
| Item | Used for | Licence | Source |
| --- | --- | --- | --- |
| GSAP 3.15 | All UI animation | GSAP Standard "no charge" licence (free incl. commercial use since 2025) | https://gsap.com/licensing |
| canvas-confetti 1.9 | Confetti bursts | ISC | https://github.com/catdad/canvas-confetti |
| Howler.js 2.2 | Audio playback | MIT | https://github.com/goldfire/howler.js |
| Lucide 1.89 | UI and prompt icons (only the used ones are bundled) | ISC (parts MIT, from Feather) | https://lucide.dev/license |
| PeerJS 1.5 | Multiplayer rooms (WebRTC). Matchmaking uses PeerJS's free public server, 0.peerjs.com | MIT | https://github.com/peers/peerjs |
| Bricolage Grotesque (via @fontsource-variable) | Display font | SIL Open Font License 1.1 | https://github.com/ateliertriay/bricolage |
| DM Sans (via @fontsource-variable) | Body font | SIL Open Font License 1.1 | https://github.com/googlefonts/dm-fonts |

## Art
| Item | Licence / origin |
| --- | --- |
| Oddo the wizard mascot (`public/art/oddo/*.webp`, source sheet `assets/art/oddo_wizard_sheet_chatgpt.png`) | Made for this game with ChatGPT image generation on the owner's account (owner owns the output under OpenAI's terms). Older miner-hat sheet kept in `assets/art`. |

## Audio (`public/audio/lib/`, picked from the owner's library `E:\EggEmpire\SoundLibrary`)
Per-file source, licence and gain are in `public/audio/lib/manifest.json`; levels in `LEVELS.md` there.

| Pack | Cues | Licence | Credit line |
| --- | --- | --- | --- |
| Abstraction (Tallbeard) Music Loop Bundle | menu and game music | CC0 | optional: "Music by Abstraction" |
| Kenney audio packs | most menu sounds, ticks, booms | CC0 | none |
| Chequered Ink 400+ Sounds | submit, reward, fanfare, count, fuse tick, win | CC0 | none |
| Kronbits 200 Free SFX | alternates | CC0 | none |
| Helton Yan, FREE Pixel Combat SFX | dive whoosh, lava, sparkle | CC BY 4.0 | **required: "Sound effects by Helton Yan (CC BY 4.0)"** |
| Shapeforms Audio Free Sound Effects | key click, invalid, join | Shapeforms licence: royalty-free in projects, no resale/redistribution of the sounds as a library | none |
| FilmCow Royalty Free SFX Library | rumble, crack, impacts | FilmCow licence: royalty-free in projects, no resale/redistribution of the sounds as a library | none |

JDSherbert UI sounds were removed (2026-12-10): its terms forbid redistributing the raw files, and a web game serves raw files.
Before publishing: the in-game credits must show the Helton Yan line; have the owner confirm the Shapeforms and FilmCow terms cover a public web build.

## Made by us (no third-party licence)
- Fallback sound effects and music loop: synthesised by `tools/gen-audio.mjs` (used when a library cue is missing).
- The dive shaft, rock layers, particles, gauge, logo and all UI: hand-written CSS / canvas / SVG.
- Prompt and answer data in `src/data/`.

## Dev-only (not in the build)
| Item | Licence |
| --- | --- |
| Vite 8 | MIT |
| TypeScript 7 | Apache-2.0 |
| @types/howler, @types/canvas-confetti | MIT |
| Pillow (tools/slice_sheet.py) | MIT-CMU (HPND) |
