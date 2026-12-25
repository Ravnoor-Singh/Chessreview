# How the analysis works

The thresholds are in `src/lib/constants.ts` and
`src/engine/budgetRules.mjs`. If this page and the code differ, the code is
right and this page has a mistake.

## Analysis presets

| Preset             | Target depth | Time per position, at most |
| ------------------ | ------------ | -------------------------- |
| Quick              | 14           | 0.6 s                      |
| Standard (default) | 18           | 1.5 s                      |
| Deep               | 22           | 4 s                        |

A slow device reaches the time limit before the target depth, and its result
is less certain. The review shows the depth that was reached. The search ends
early when the best move has not changed for 4 depths and the score moved
less than 0.15 pawns. Positions where the evaluation jumps are searched
again, at Standard with up to twice the time.

## Accuracy

`src/analysis/accuracy.ts` follows
[Lichess's published method](https://lichess.org/page/accuracy):

1. **Win chance** of a position, evaluation limited to ±10 pawns:
   `50 + 50 · (2 / (1 + e^(−0.00368208 · centipawns)) − 1)`
2. **Move accuracy**, from the win chance the move lost (`Δ`):
   `103.1668 · e^(−0.04354 · Δ) − 3.1669 + 1`, limited to 0–100
3. **Game accuracy**: the average of a weighted mean (moves in sharp phases
   count more) and the harmonic mean (bad moves count more). With fewer than
   6 moves a player gets none.

`node scripts/validate-accuracy.mjs` compares it with Lichess's own numbers
for 18 real games: 0.35 points apart on average, 1.14 at most. The
comparison uses Lichess's evaluations, so it checks the formula, not the
engine.

**Reading it.** Accuracy says how close the moves were to the engine's
choice in this one game. It depends on the opponent and on how sharp the game
was. That is why the app names a rough band ("Club-level play") and no
rating: on 250 Lichess games, the best formula still missed the rating by
about 430 points.

## Move labels

The first rule that fits decides:

1. **Forced**: only one legal move.
2. **Book**: a known opening position, without a gap since move 1. Coming back
   to a position that was already on the board does not count.
3. **Brilliant**: a sound sacrifice among the engine's top moves, not already
   winning. Rarely more than one in ten moves.
4. **Great**: the best move where all others are clearly worse, or a turning
   point.
5. **By expected points lost** (win chance lost ÷ 100), see the table.
6. **Miss**, afterwards: the opponent erred and the reply gave the chance
   away.

| Expected points lost, up to | Strict | Balanced (default) | Generous |
| --------------------------- | ------ | ------------------ | -------- |
| Best                        | 0.002  | 0.005              | 0.010    |
| Excellent                   | 0.010  | 0.020              | 0.035    |
| Good                        | 0.030  | 0.050              | 0.080    |
| Inaccuracy                  | 0.070  | 0.100              | 0.150    |
| Mistake                     | 0.150  | 0.200              | 0.280    |
| Blunder                     | above  | above              | above    |

The labels will not always match those of Chess.com, whose rules are not
public. Close to a limit, a little more depth can change a label.
`tests/fixtures/games/CALIBRATION.md` shows how often each label occurs in
real master games.

## Draws

- Stalemate, too little material, the same position five times and 75 moves
  without a capture or pawn move end the game: 0.0.
- The same position three times and 50 such moves only end it when a player
  claims the draw. The app counts them when the game was drawn there; when it
  went on, the engine's evaluation stands.

## Clocks

Time spent is the player's previous clock minus the current one plus the
increment, from the `[%clk]` notes in the PGN. Without them the app shows no
times.

## Screenshots

The board is found by its grid, and each square is compared with the app's
own piece pictures. No trained model is involved. The result always opens in
the board editor, with uncertain squares marked.

| Test pictures                            | Squares read correctly |
| ---------------------------------------- | ---------------------- |
| 26 Lichess screenshots                   | 100 %                  |
| 16 simulated phone screenshots           | 100 %                  |
| 6 rotated or heavily compressed pictures | 97.9 %                 |
| 3 photographs of real boards             | 28.7 %                 |

- **Photographs do not work reliably.** Hence the "Beta" label.
- White is assumed to be at the bottom. "Swap orientation" turns the board.
- Whose move it is cannot be seen in a picture and has to be chosen.
- Unusual piece sets, 3D boards and photographed screens are read worse.
- To measure your own pictures: `npm run vision:eval -- <folder>`, each with a
  `.fen` file next to it. Do not commit screenshots of other sites.

## Not supported

- **Chess960**: chess.js cannot castle by its rules. The app says so instead
  of analysing the game as standard chess.
- **Broken PGN**: the part before the first illegal move can be analysed.
