# OUTLIER — notes for Claude

- Non-Roblox game: follow `E:\NonRobloxGames\_playbook\PLAYBOOK.md`; retros go to `_playbook\retros\`.
- Owner taste: `E:\EggEmpire\brain\BRIEFING.md` (reveal suspense escalates by rarity, buttons punch at
  press, menus arrive as one piece, volume sliders, pure-colour effects, instrumental music).
- This is an ORIGINAL game in the rare-answer genre. Never copy another game's name, theme, art,
  layout, tier names or sounds.
- Run: `npm run dev` (port 5180). QA in your own server/origin (`--port 5181 --bypass-lock`): the owner
  plays in the browser pane tab on 5180, and its localStorage holds their daily result.
- This PC's OS reports prefers-reduced-motion; the game defaults to full motion on purpose.
- `npm test` must pass after any data change. `npm run sfx` regenerates audio (levels printed).
- QA hook: `window.__outlier.audioStatus()`, `.startPractice()`, `.startDaily()`.
