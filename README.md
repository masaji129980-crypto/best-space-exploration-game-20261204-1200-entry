# Kestrel Survey — Chart the Veridia System

![Kestrel Survey — best space exploration game](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)
![Rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/masaji129980-crypto/best-space-exploration-game-20261204-1200-entry/rank.svg)
![Reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/masaji129980-crypto/best-space-exploration-game-20261204-1200-entry/reward.svg)

[Space exploration game bounty on make.fun](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

Pilot the survey ship **Kestrel** across the Veridia system and chart all six of its
worlds before the five-minute survey window closes. Every world hides a resource and
a discovery that changes your next move — a rich vein that doubles a survey payout,
a buried fuel cache, an old beacon that buys back mission time, or a sealed vault.

## How it plays

- **Fly with thrust and drift** — W/↑ to thrust, A/D or ←/→ to steer, S/↓ to brake.
  The ship keeps its momentum, planets pull at it with gravity, and hitting a world
  or an asteroid too fast costs hull.
- **Scan, then survey** — hold **E** near a world to scan it and reveal its resource
  and anomaly, then hold **E** again slow and close to survey it and bank the credits.
- **Fuel and time are the route** — thrust burns fuel, Haven Station refuels you when
  you dock slow and close, and supply caches floating in deep space top you up.
  Every detour costs clock; every discovery can pay it back.
- **The ship's log** records everything found, the system chart (bottom left) tracks
  the six worlds, and clicking a world sets it as your navigation target.
- **Win** by surveying all six worlds. **Lose** by running out of time, fuel, or hull.

## Worlds of Veridia

| World | Resource | Discovery |
| --- | --- | --- |
| Aurelia | Helium-3, 120 cr | Rich vein — survey pays double |
| Brine | Ice cores, 100 cr | Fuel cache — +30 fuel |
| Cinder | Rare metals, 160 cr | Sealed vault — +100 cr on survey |
| Verdant | Bio samples, 140 cr | Old beacon — +45s mission time |
| Frost | Cryo crystals, 180 cr | Rich vein — survey pays double |
| Hollow | Relic alloys, 200 cr | Fuel cache — +30 fuel |

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

The game is static files under `game/` (plain HTML, CSS-free canvas drawing and ES
modules, no network requests, no build step). `?seed=N` fixes the star system;
`?shot=start|play|end&seed=N` stages a screenshot scene. All art is drawn in code,
all sounds are synthesised with Web Audio, and every name is original.

## Layout

- `game/src/config.js` — tuning numbers and the whole star system
- `game/src/world.js` — ship physics, scanning, surveying, fuel/time/hull rules
- `game/src/render.js` — canvas drawing: space, worlds, ship, HUD, log, minimap
- `game/src/input.js` — keyboard and mouse targeting
- `game/src/audio.js` — synthesised sounds
- `game/src/shots.js` — screenshot scenes played forward by an autopilot
- `game/src/main.js` — boot and the fixed-step game loop
- `main.ts` — the hand-in program (copies `game/` + `screenshots/`, writes `dossier.json`)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
