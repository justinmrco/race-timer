# Race cube timer

A 3x3 timer where every solve is a race along a track. Works offline and keeps solves in your browser.

- Hold `Space`, let go to start, press any key to stop. Tap `Space` for 15 seconds of inspection. `Esc` cancels.
- `Ctrl+K` finds everything else: sessions, hiding the time, animations, backup, import.
- `Progress` shows your times by solve, session or day.
- `←` and `→` step through scrambles, so you can retry an earlier one.
- A ghost chases your cube and draws level exactly at your average (or best) time. Click `Racing your average` to change it.
- Click an average to see the solves behind it, for your latest and your best.
- `Splits`: tap after cross, F2L and OLL to see which stage costs you the most. Off until you turn it on.
- Colors: nine themes, each with a light and a dark version (`src/themes.ts`; `tests/themes.test.ts` checks that all 18 are easy to read).
- `Practice`: random scrambles for PLL and OLL cases, slow ones more often. Kept out of your sessions.
- Click the session to name it.
- Used another timer? Type the time: just press the number keys, then `Enter`.
- Click a dot to see that solve: its scramble, both sides of the cube, its place, penalties, and solving it again. Click the scramble to see the cube.

## Run

```
npm install
npm run build
npm run preview
```

`npm run dev` is for working on the code (no offline mode), `npm test` runs the tests.

## Where things are

- `src/timer.ts` key timing, `src/stats.ts` averages and targets, `src/cube.ts` cube preview
- `src/scrambles.ts` random-state scrambles from cubing.js, `src/store.ts` saving and backups
- `src/splits.ts` stages, `src/drills.ts` and `src/drillView.ts` practice, `src/cases.json` the 78 cases (checked and written by `node scripts/cases.mjs`)
- `src/ghost.ts` the chase, `src/solveView.ts` the solve window, `src/averageView.ts` the averages window
- `src/progress.ts` trends and grouping, `src/progressView.ts` the chart
- `src/main.ts` and `src/style.css` the screen

Click "Save to a file" (Chrome or Edge) and every solve is also written to a file you choose. To restore, pick that same file again: its solves are read in before anything is written.

Solves belong to the web address you use. To move them to another address, export a backup and import it there.
