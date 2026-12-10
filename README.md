# OUTLIER

A daily word game about obscurity. Five prompts a day ("Name a fish", "Name an anime"); type one
real answer each. The more obscure your answer, the deeper it dives through the earth's layers
(SURFACE → BEDROCK → CAVERN → CRYSTAL → MAGMA → CORE) and the more you score. How it's judged:
[RARITY.md](RARITY.md).

Mascot: **Oddo**, a rogue-scholar wizard with a molten-crystal staff (ChatGPT art), animated from sprite sheets (`public/art/oddo/anim/`). The world behind the game is painted in his style (`public/art/bg/`). New sheets: `python -I tools/slice_anim.py <sheet.png> <out.webp> 4 2 8 --green`; new backgrounds: `python -I tools/bg_art.py <png> <id>`.

Modes: the daily five, practice, and **Play with friends**: rooms with a 4-letter code, either
**Rarest Wins** (everyone answers, the most obscure answer takes the round) or **Hot Potato**
(name something new before the fuse burns out; 3 lives).

## Run it

```powershell
npm install   # first time only
npm run dev   # opens http://127.0.0.1:5180
```

Other commands: `npm run build` (typecheck + production build into `dist/`), `npm test` (rarity
engine + dataset checks), `npm run fame` (re-rate answer obscurity from Wikipedia after adding
answers), `npm run sfx` (regenerate the fallback synth sounds).

`.npmrc` pins npm scripts to `cmd.exe`: this PC's global npm script shell points at a Git bash
that cannot start. The GitHub Pages workflow overrides it with bash.

## Publish

`.github/workflows/pages.yml` tests, builds and deploys to GitHub Pages on every push to `main`
(repo Settings > Pages > Source: GitHub Actions). Multiplayer works from the published link: rooms
relay through free public MQTT brokers (HiveMQ and EMQX), so friends on any network can join.

## Stack

TypeScript + Vite, plain DOM.

| Area | Library |
| --- | --- |
| Animation | GSAP; one pooled canvas for particles |
| Audio | Howler.js; CC0/CC BY sounds and music from the owner's library, synth fallback |
| Multiplayer | MQTT.js over public brokers |
| Icons | Lucide |
| Fonts | Archivo (display), DM Sans (body), self-hosted via Fontsource |

Every third-party item and its licence: [LICENSES.md](LICENSES.md).

## Layout

- `src/core/rarity.ts` judging, did-you-mean, scoring; `learn.ts` Wikipedia check + learned answers
- `src/data/prompts_*.ts` the answer lists; `public/data/fame.json` obscurity ratings
- `src/ui/shaft.ts` the dive world (also the background), `particles.ts`, `mascot.ts`
- `src/screens/` title, play, results, multiplayer, drawers; `src/net/` rooms and game rules
- `tools/` tests, `check-prompts.ts`, `fame.ts`, icon map generator, sprite-sheet slicer
- [ROADMAP.md](ROADMAP.md) what's done and what's next
