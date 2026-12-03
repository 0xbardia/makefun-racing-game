# makefun-racing-game

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/0xbardia/makefun-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/0xbardia/makefun-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Cliffside Grand Prix — a 2D top-down racing game on the Sunset Cliff Circuit, a coastal loop with a long south straight, a cliff-top east straight above the ocean, a tight north hairpin and an S-curve down the west side. Drive the red Comet against three rivals (Vex, Mara and Ivo) over 3 laps: brake early for the corners, drift the hairpin, stay on the asphalt or the grass bleeds your speed, and cross the chequered line after every checkpoint to count a lap.

## How to play

- **↑ / W** accelerate, **↓ / S** brake and reverse, **← → / A D** steer
- **Space** handbrake drift — slide the rear out through the hairpin
- **Enter** or click **START RACE** to start, **R** to restart, **M** to mute
- Win the race: 3 laps, checkpoints at every quarter stop track-cutting, lap times and best lap on the HUD, live position (1st–4th), and a results table at the finish

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network: `game/` is plain static files (canvas 2D, ES modules, WebAudio sounds made in code).

## What is in here

- `game/index.html` + `game/src/` — the game, split by job: `config.js` (tuning), `track.js` (the circuit), `car.js` (physics), `ai.js` (rival drivers), `input.js`, `render.js`, `audio.js`, `main.js` (race state), `shots.js` (screenshot staging)
- `main.ts` — the make.fun entrypoint: copies `game/` and `screenshots/` to the output dir and writes `dossier.json`
- `screenshots/` — 3 real renders of the game running in a browser (cover first)

---

<sub>Entered on [make.fun](https://make.fun/?ref=5pgkmt01&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
