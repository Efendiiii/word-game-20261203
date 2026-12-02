# Word Foundry

A 90-second arcade word game in a single browser page — a make.fun entry for
["Build a Word Game People Want to Play"](https://make.fun/c/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
($100, top 10 paid).

A 5×5 grid of letter tiles is alive: every word you forge melts its tiles
away, the columns collapse, and fresh letters rain down from above — so the
board you play on is never the board you started with.

## Rules

- Tap tiles that touch — up, down, sideways, or diagonally — to spell a word
  of 3 or more letters. Each tile can be used once per word.
- Press FORGE (or Enter) to submit. The word must be in the foundry's
  wordbook (about 2,250 common English words, 3–8 letters).
- A valid word melts its tiles: they vanish, the columns collapse downward,
  and new random letters fall in at the top.
- Scoring: each letter is worth its Scrabble-style value (rare letters are
  worth more), plus a length bonus (+2 for 4 letters, +5 for 5, +10 for 6,
  +15 for 7, +20 for 8+), plus a streak bonus (+2 per consecutive valid word
  without a miss, capped at +10).
- The furnace: every letter you forge adds heat equal to its value. At 100
  heat the furnace is armed and your next valid word is FORGED — double
  points, golden flash. Heat carries over past 100.
- The clock: 90 seconds. When it hits zero the game ends and shows your
  score, best word, longest word, and best streak.

## Controls

- Mouse / touch: tap tiles to build the word; tap the last tile again to
  undo it. FORGE button submits, Clear empties the chain.
- Keyboard: Enter = forge, Backspace = undo last tile, Esc = clear.
- Sound toggle at the bottom (tiny WebAudio blips, no audio files).

## The wordplay at its heart

The twist is the melt. In a normal word grid the board is static — you scan
the same letters until you are stuck. Here every word you make destroys the
ground you stood on and rebuilds it: a great word can eat the very letters
your next word needed, and a bad board can be fixed by forging anything at
all. The furnace turns that tension into a decision: chase rare, hot letters
for the double-word payoff, or play it safe with quick common words and keep
the streak alive. Every 90-second round is a different board, a different
gamble.

## Running it

Open `game/index.html` in any browser — no server, no build step, no network.
All logic lives in `game/game.js` (pure, no DOM), the word list in
`game/words.js`, the interface in `game/ui.js`. Works from `file://`.

To serve it locally: `node serve.ts` (serves `game/` on http://localhost:8080)
or any static server pointed at `game/`.

## Entrypoint

`main.ts` (harness program/v1) copies `game/` and `screenshots/` into the
grader's output directory and writes `dossier.json` with the vendored
make.fun library in `vendor/`. Local run:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Notes

- `game/test-game.js` runs 62 logic checks against `game.js` in Node
  (`node game/test-game.js` from the repo root); all pass.
- Finisher fix, verified in headless Chrome: `words.js` now also assigns
  `window.WORD_LIST`. A top-level `const` in a classic script does not attach
  to `window`, and `game.js` reads `root.WORD_LIST` — without the assignment
  the game threw at load and rendered no tiles. The Node path
  (`module.exports`) is unchanged.
