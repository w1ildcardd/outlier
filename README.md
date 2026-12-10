# OUTLIER

A daily word game where the rarest answer wins. Five prompts a day ("Name a fruit"); type one real
answer each; a panel of 1,000 people was asked first, and the fewer of them said what you said, the
more you score. Nobody said it? **UNICORN**.

Mascot: **Oddo**, a lemon-yellow one-eyed blob who stands apart from a crowd of grey two-eyed blobs.

## Run it

```powershell
npm install   # first time only
npm run dev   # opens http://127.0.0.1:5180
```

Other commands: `npm run build` (typecheck + production build into `dist/`), `npm test` (rarity
engine + dataset checks), `npm run sfx` (regenerate every sound and the music loop).

`.npmrc` pins npm scripts to `cmd.exe`: this PC's global npm script shell points at a Git bash
that cannot start.

## Stack (and why)

TypeScript + Vite, plain DOM: a 2D UI game needs crisp text, real inputs and CSS polish more than a
canvas engine, and Vite gives instant reloads and a tiny static build.

| Area | Library |
| --- | --- |
| Animation | GSAP (timelines, elastic springs, staggered grids) |
| Confetti | canvas-confetti (worker canvas) |
| Audio | Howler.js (pooled sounds, fades, buses for music / effects / menu) |
| Icons | Lucide |
| Fonts | Bricolage Grotesque (display), DM Sans (body), self-hosted via Fontsource |
| Sound + music | Our own: synthesised by `tools/gen-audio.mjs`, no third-party audio |

Every third-party item and its licence: [LICENSES.md](LICENSES.md).

## Layout

- `src/core/rarity.ts` judging and scoring (design: [RARITY.md](RARITY.md))
- `src/core/daily.ts` seeded daily set, `store.ts` saves, `audio.ts` sound
- `src/data/` 40 prompts, about 8,500 valid answers
- `src/ui/` mascot, crowd, effects, background; `src/screens/` title, play, results, drawers
- `tools/` audio generator and tests
- [ROADMAP.md](ROADMAP.md) what's done and what's next
