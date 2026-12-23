# Senja Grand Prix — Kart Pantai Kasemen

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/ahmadmulyadi1507/makefun-kart-racer-20261222/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/ahmadmulyadi1507/makefun-kart-racer-20261222/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node](https://img.shields.io/badge/Node-%3E%3D22-339933)](https://nodejs.org)

A complete kart racer at sunset on the Kasemen coast, playable from static
files — no downloads, no network. Eight karts on the grid, three laps past
the beach, the lighthouse hill and the harbour hairpin, under a dusk sky
over the Sunda Strait with a volcano on the horizon.

**You start 8th.** Chase the field down, grab item boxes, and cross the
finish first:

- **Cabai Turbo** — a fiery chili boost with flame exhausts.
- **Kerang Shield** — a shell bubble that blocks one hit.
- **Kelapa Drop** — leave a coconut hazard for the kart behind you.

Rivals have names, skills and rubber-band pacing; they pick up items, drop
coconuts, spin out and fight for the racing line. The HUD shows your
position, lap counter, race clock, last/best lap, a live minimap with the
whole field, your item slot and a speedometer. Sand off the asphalt is
slow, curves push you wide, and rear-ending a rival costs speed.

## How to play

- **Keyboard** — `↑`/`W` accelerate, `↓`/`S` brake, `←`/`→` or `A`/`D`
  steer, `Space` use item, `P`/`Esc` pause, `M` mute, `R` restart,
  `Enter` start.
- **Mouse / touch** — hold to drive and steer toward your pointer; tap the
  centre-bottom to use your item.
- Countdown on the grid, final-lap banner, full results table with times,
  and one-key rematch.

Sound is synthesised with Web Audio (engine, countdown, pickups, boosts,
bumps, finish jingle) — no audio files, no network requests. Every kart,
palm, lighthouse and grandstand is drawn procedurally on canvas.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

For the make.fun entry package (copies `game/` + `screenshots/` and
writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Requires Node.js 22 or newer. MIT license.
