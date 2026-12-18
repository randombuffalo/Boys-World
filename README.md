# Boy's World

A top-down, pixel-art tower defense game where **you play the goblins** and the
vikings are the bad guys. Defend your tribe's pile of shinies across 5 levels.

## Play

```bash
npm install
npm run dev        # local dev server with hot reload
npm run build      # production build into dist/
```

## Live and staging

| Branch | URL |
| --- | --- |
| `main` | https://randombuffalo.github.io/Boys-World/ |
| `staging` | https://randombuffalo.github.io/Boys-World/staging/ |

Workflow: put changes on `staging`, play-test them at `/staging/`, then merge
`staging` into `main` to ship. Every push to either branch rebuilds the whole
site (see `.github/workflows/deploy.yml`). The staging build shows a
"STAGING BUILD" badge and keeps its own saves, so testing never touches live
progress. Pages must be set once to Settings → Pages → Source: **GitHub Actions**.

## How it plays

- **Build anywhere** on open grass. Vikings always take the shortest route to your
  camp, so towers and Junk Walls reshape their path, but you can never fully block it.
- **Chief Snagtooth** (the hero): tap/click the ground or use WASD/arrows to move him.
  He fights vikings near his post on his own, Space swings his club, and **STOMP**
  stuns everything nearby. If he falls he respawns after 12 seconds; the game only
  ends when the shinies run out.
- **Structures take damage.** Every wall and tower has health. Vikings weigh walking
  your maze against chopping through it: a structure counts as `1 + hp/8` extra tiles
  of walking, so long mazes of flimsy walls get hacked open (and damaged walls attract
  even more choppers). Upgrade walls (Junk → Spiked → Stone; spikes hurt choppers),
  pay to **repair** (cost scales with damage; `R`), or park the Chief next to a
  structure and he patches it for free while no vikings are around. Damaged structures
  sell for less.
- **Waves** never start on their own: press NEXT WAVE (or Enter) when you're ready.
- **Gold** comes from bonks, clearing waves, and calling a wave while vikings are still on the field.
  Spend it on more towers or on upgrades (3 levels each).
- Lose a shiny every time a viking reaches the camp. Lose them all and it's over.
  Stars depend on how many shinies you keep.

| Tower | Role |
| --- | --- |
| Junk Wall | Cheap blocker for mazing; upgrades to Spiked and Stone Wall |
| Spear Chucker | Fast single target |
| Firepot Lobber | Splash, ignores armor |
| Bog Shaman | Slows + chain zaps |
| Rock Gang | Short range, heavy hit, knockback, ignores armor |
| Stumpling Den | Final unlock (level 5): grows up to 3-4 Stumplings that patrol around it, hold vikings in place and claw through armor |

Keyboard: `WASD`/arrows move the Chief, `Space` swing, `Q` stomp, `1`–`6` towers, `Enter` next wave, `F` speed, `U` upgrade, `R` repair (selected, or all), `X` sell, `Esc` cancel/pause. The ♪ button toggles music; the pause menu has music and sound-effect volume.

## Code map

- `src/consts.ts`: tower and enemy stats (balance lives here)
- `src/levels.ts`: ASCII maps and wave lists for each level
- `src/grid.ts`: map parsing, flow-field pathfinding, path-blocking checks
- `src/art.ts`: all pixel art, drawn in code (no image files)
- `src/audio.ts`: synthesized sound effects and goblin/viking voices (no audio files), volume settings
- `src/music.ts`: synthesized music: Goblin Camp Jig (menus), Sneaky Swamp (building),
  Chiptune Raid (waves), Viking War Drums (the Jarl's wave)
- `src/game.ts`: game rules, update loop, rendering, HUD
- `src/main.ts`: boot, input, title and level-select screens
