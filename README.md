# Stadium Senja — a soccer game

[![Soccer Game](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/zesty-pika-87/best-soccer-game-20261207-1600-v1-entry/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/zesty-pika-87/best-soccer-game-20261207-1600-v1-entry/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

An original 5-a-side soccer game for the
[make.fun best-soccer-game-20261207-1600 bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).
Dusk Derby at Stadium Senja: Senja Blues (you) versus Ember Reds (AI), a
two-minute match under the floodlights, with a crowd that bounces and erupts
every time the net ripples.

## How to play

- **WASD / arrows** — move the controlled player (yellow ring). The game
  switches control to whoever has the ball, and to the nearest defender when
  the other side has it.
- **X** — pass. The pass picks the best open mate: it rewards forward
  progress and a clear lane, and avoids a mate standing on your toes or a
  defender standing in the corridor.
- **C or Space** — shoot. Shots rise and aim at the far corner from the
  keeper, with a little error, so a well-placed shot beats a diving keeper
  and a rushed one does not.
- **Shift** — sprint. It drains stamina; a tired player (under 20) runs at
  half speed until it recovers.
- **Click** — pass to that spot.
- **Enter** — kick off / play again. **P** — pause.

The other side plays for real: it presses the carrier, tackles, meets its
own passes, dribbles away from a press, and shoots when it finds a lane.
Keepers track the ball, dive at shots, and need a beat to react to a fresh
strike. The scoreboard, clock, stamina bar, and possession split are always
on screen; a goal brings the banner, confetti, and a crowd roar.

## Play it

Static files under `game/` — no build step, no network. Serve them and open
in a desktop browser:

```
node serve.ts
# open http://localhost:8080
```

## Layout

- `main.ts` — hands the game in: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` with the kit's `vendor/makefun-game.ts`.
- `game/index.html` — the page: canvas stage and a screen-reader status line.
- `game/src/main.js` — boot, the fixed-step loop, the four screens (title,
  play, paused, full time), and the `?shot=` screenshot staging.
- `game/src/world.js` — the match: players, ball physics, passing, pressing,
  tackling, shooting, stamina, keepers, goals, clock, stats.
- `game/src/config.js` — pitch, physics, formations, match length.
- `game/src/random.js` — the seeded RNG behind every deterministic match.
- `game/src/input.js` — keyboard and mouse, read as one control per frame.
- `game/src/audio.js` — synthesized kicks, whistles, and crowd noise.
- `game/src/render.js` — striped pitch, stands, crowd, kits, scoreboard,
  banners, confetti, and the full-time report.
- `game/src/shots.js` — the autopilot and the deterministic `?shot=` scenes.
- `screenshots/` — 4 real renders of the game's own code.

Built for [make.fun](https://make.fun/?ref=1aaz13gb).
