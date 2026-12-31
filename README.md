# Hurry Hard! Frostline Curling Championship

[![make.fun](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/sensuals/frostline-curling-club/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/sensuals/frostline-curling-club/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

A complete curling match in the browser: six ends, eight stones a side,
the hammer passing to the team that did not score, and a skip's-eye view
of the whole sheet from above — house rings, guards, brush trail, and the
end, hammer and score always on screen.

You skip Crimson on the Frostline Tour: eight rival skips between you and
the club trophy, from Pippa Lark the Corner Guard to Elsa Frostline the
Founder, each with a style the AI actually plays. The opposing skip reads
the house and searches real simulated shots — draws, guards, freezes and
takeouts — before calling its stone. Ice changes character every end
(fast, true, heavy), a broadcast booth calls every shot, the house zoom
and the umpire's measure settle close ends, and the last delivery replays
as a ghost line. Press L for tour standings, or T for two-player hotseat.

## How to play

- **Aim** with the mouse. The dotted line is the skip's read: where the
  stone will bend and where it will rest (button, 4-foot, guard…).
- **Weight** with W/S or the wheel. Guard ≈ 284, draw ≈ 316, takeout ≈ 492.
- **Curl** with Q/E. The handle bends the stone late as it slows, exactly
  when a draw needs to curl behind a guard.
- **Deliver** with SPACE or a click. Keys 1–4 call Draw, Guard, Freeze,
  Takeout and set the weight for you.
- **Sweep** by holding the mouse or SPACE while the stone slides: sweeping
  melts the ice film, so the stone carries farther and its line
  straightens. The brush trail shows where you swept.
- **Scoring** follows the real rules: only the team closest to the button
  scores, one point per stone closer than the opponent's best. Blank ends
  keep the hammer. Free guards cannot be removed in the first four stones.
  Tied after six ends? An extra end decides it.

D cycles the AI skip (Club / Pro / Skip — deeper search, smaller misses),
M mutes the rink sound, H shows help, R restarts the match.

## Run it

Static files, no build step, no network:

```sh
python3 -m http.server --directory game
# open http://localhost:8000
```

Hand the entry in with `node main.ts` (Node 22): it copies `game/` and
`screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes
`dossier.json` with the vendored make.fun library.

## Structure

- `game/src/config.js` — sheet geometry, teams, physics constants, shot presets
- `game/src/physics.js` — ice drag, curl, granite collisions, projected line
- `game/src/scoring.js` — end scoring, hammer, match result
- `game/src/ai.js` — the opposing skip's shot search and position grading
- `game/src/tournament.js` — the eight rival skips, tour standings, ice conditions
- `game/src/commentary.js` — broadcast play-by-play for calls, sweeps and measures
- `game/src/render.js` — sheet, house, stones, sweepers, brush trail, HUD
- `game/src/audio.js` — synthesised rumble, clack and broom swish (no files)
- `game/src/main.js` — match flow, input, screenshot scenes

Original idea, art, names and sound. MIT licensed.
