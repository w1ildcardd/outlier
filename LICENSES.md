# Third-party libraries and assets

Everything shipped in the game build. Dev-only tools are listed at the end.

| Item | Used for | Licence | Source |
| --- | --- | --- | --- |
| GSAP 3.15 | All UI animation | GSAP Standard "no charge" licence (free incl. commercial use since 2025) | https://gsap.com/licensing |
| canvas-confetti 1.9 | Confetti bursts | ISC | https://github.com/catdad/canvas-confetti |
| Howler.js 2.2 | Audio playback | MIT | https://github.com/goldfire/howler.js |
| Lucide 1.89 | UI icons | ISC (parts MIT, from Feather) | https://lucide.dev/license |
| Bricolage Grotesque (via @fontsource-variable) | Display font | SIL Open Font License 1.1 | https://github.com/ateliertriay/bricolage |
| DM Sans (via @fontsource-variable) | Body font | SIL Open Font License 1.1 | https://github.com/googlefonts/dm-fonts |
| Emoji on prompt cards | Prompt icons | Rendered by the player's own system emoji font; none bundled | — |

## Made by us (no third-party licence)
- Every sound effect and the music loop: synthesised by `tools/gen-audio.mjs`.
- Oddo the mascot, the crowd blobs, the gauge, logo and all UI: hand-written SVG / CSS.
- Prompt and answer data in `src/data/`.

## Dev-only (not in the build)
| Item | Licence |
| --- | --- |
| Vite 8 | MIT |
| TypeScript 7 | Apache-2.0 |
| @types/howler, @types/canvas-confetti | MIT |

Not used: Lottie (no animation files we could license cleanly; Oddo is animated with GSAP instead),
a UI component kit (plain DOM keeps the bundle at ~107 KB gzipped).
