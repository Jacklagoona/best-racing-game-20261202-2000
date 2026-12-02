# Afterglow Circuit

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Jacklagoona/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Jacklagoona/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A self-contained, offline arcade racer set on a neon-lit harbor street circuit. Race five laps against three rivals, manage your speed through the bends, use the rechargeable boost to pass, and cross the chequered line.

## Play

Open `game/index.html` in a modern browser, or run the local static server from the repository root:

```sh
node serve.ts
```

Then visit <http://localhost:8080>. Press **Enter** or click to start. **W / Up** accelerates, **S / Down** brakes, **A / D** or **Left / Right** steer, **Space** uses boost, and **P / Esc** pauses. On-screen mouse/touch controls are also available; click and drag to steer.

## Bundle

Run with Node 22 or newer:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

The command copies `game/` and `screenshots/` into `out/` and writes `out/dossier.json`.

Screenshot scenes can be rendered deterministically with `?shot=start|play|finish&seed=1`.
