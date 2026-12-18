# Goblin Hoard

A top-down, pixel-art tower defense game where **you play the goblins** and the
vikings are the bad guys. Defend your tribe's pile of shinies across 5 levels.

## Play

```bash
npm install
npm run dev        # local dev server with hot reload
npm run build      # production build into dist/
```

Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`
(enable it once in the repo: Settings → Pages → Source: **GitHub Actions**).

## How it plays

- **Build anywhere** on open grass. Vikings always take the shortest route to your
  camp, so towers and Junk Walls reshape their path, but you can never fully block it.
- **Chief Snagtooth** (the hero): tap/click the ground to move him. He fights
  vikings near his post, levels up, and has a **STOMP** that stuns everything nearby.
- **Gold** comes from bonks, clearing waves, and calling waves early (gong).
  Spend it on more towers or on upgrades (3 levels each).
- Lose a shiny every time a viking reaches the camp. Lose them all and it's over.
  Stars depend on how many shinies you keep.

| Tower | Role |
| --- | --- |
| Junk Wall | Cheap blocker for mazing |
| Spear Chucker | Fast single target |
| Firepot Lobber | Splash, ignores armor |
| Bog Shaman | Slows + chain zaps |
| Rock Gang | Short range, heavy hit, knockback, ignores armor |

Keyboard: `1`–`5` towers, `Space` gong, `Q` stomp, `F` speed, `U` upgrade, `Esc` cancel/pause.

## Code map

- `src/consts.ts`: tower and enemy stats (balance lives here)
- `src/levels.ts`: ASCII maps and wave lists for each level
- `src/grid.ts`: map parsing, flow-field pathfinding, path-blocking checks
- `src/art.ts`: all pixel art, drawn in code (no image files)
- `src/audio.ts`: synthesized sound effects and goblin/viking voices (no audio files)
- `src/game.ts`: game rules, update loop, rendering, HUD
- `src/main.ts`: boot, input, title and level-select screens
