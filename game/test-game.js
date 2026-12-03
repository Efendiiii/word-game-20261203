// WORD FOUNDRY — logic tests (Node). Run: node test-game.js
// Exercises the pure logic in game.js: grid, selection, validation, scoring,
// melt/refill, furnace, timer, edge cases, plus a full simulated playthrough.
"use strict";

const { Game, WORD_SET, WORD_LIST, SIZE, GAME_SECONDS, FORGE_AT, adjacent, lengthBonus } = require("./game.js");

let passed = 0;
let failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; console.log("  FAIL " + name + (extra !== undefined ? " — " + JSON.stringify(extra) : "")); }
}

// Deterministic rng so the tests are repeatable.
function makeRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

console.log("== word list sanity ==");
check("list has 500+ words", WORD_LIST.length >= 500, WORD_LIST.length);
const seen = {};
let badWords = [];
for (const w of WORD_LIST) {
  if (!/^[A-Z]{3,8}$/.test(w)) badWords.push(w);
  if (seen[w]) badWords.push("dup:" + w);
  seen[w] = true;
}
check("all words 3-8 uppercase letters, no duplicates", badWords.length === 0, badWords.slice(0, 5));

console.log("== grid ==");
const g1 = new Game({ rng: makeRng(7) });
check("grid is 5x5 (25 tiles)", g1.grid.length === 25);
const vowels = g1.grid.filter((l) => "AEIOU".indexOf(l) !== -1).length;
check("grid has >= 8 vowels", vowels >= 8, vowels);
check("starts playing with 90s", g1.status === "playing" && g1.timeLeft === GAME_SECONDS);

console.log("== adjacency ==");
check("neighbors adjacent (0,1)", adjacent(0, 1) === true);
check("diagonal adjacent (0,6)", adjacent(0, 6) === true);
check("same tile not adjacent", adjacent(0, 0) === false);
check("far tiles not adjacent (0,2)", adjacent(0, 2) === false);
check("row wrap not adjacent (4,5)", adjacent(4, 5) === false);

console.log("== selection rules ==");
const g2 = new Game({ grid: "ABCDEFGHIJKLMNOPQRSTUVWXY".split(""), rng: makeRng(1) });
check("select first tile ok", g2.select(0) === true);
check("select non-adjacent rejected", g2.select(2) === false);
check("select adjacent ok", g2.select(1) === true);
check("re-select earlier tile rejected", g2.select(0) === false);
check("tap last tile undoes it", g2.select(1) === true && g2.selected.length === 1);
g2.clearSelection();
check("clear empties selection", g2.selected.length === 0);
check("out-of-range index rejected", g2.select(25) === false && g2.select(-1) === false);

console.log("== submit edge cases ==");
const g3 = new Game({ grid: "ABCDEFGHIJKLMNOPQRSTUVWXY".split(""), rng: makeRng(2) });
check("submit empty selection rejected", g3.submit().ok === false && g3.submit().reason === "empty");
g3.select(0); g3.select(1); // "AB"
const short = g3.submit();
check("2-letter word rejected as too-short", short.ok === false && short.reason === "too-short");
check("streak reset after too-short", g3.streak === 0);

console.log("== valid word flow ==");
// Grid where the top row spells C-A-T plus filler. Row 0: C A T D E.
const gridCat = ["C","A","T","D","E","F","G","H","I","J","K","L","M","N","O","P","Q","R","S","T","U","V","W","X","Y"];
const g4 = new Game({ grid: gridCat, rng: makeRng(3) });
g4.select(0); g4.select(1); g4.select(2);
check("current word is CAT", g4.currentWord() === "CAT");
const before = g4.grid.slice();
const res = g4.submit();
check("CAT accepted", res.ok === true && res.word === "CAT");
check("CAT points = C3+A1+T1 + len3 bonus 0 = 5", res.points === 5, res.points);
check("score updated", g4.score === 5);
check("word recorded", g4.wordsFound.length === 1 && g4.wordsFound[0].word === "CAT");
check("furnace gained CAT heat (3+1+1=5)", g4.furnace === 5, g4.furnace);
check("streak is 1", g4.streak === 1);
check("grid still 25 tiles after melt/refill", g4.grid.length === 25);
check("melted cells refilled (top row changed)", g4.grid.slice(0, 3).join("") !== before.slice(0, 3).join(""));
check("selection cleared after submit", g4.selected.length === 0);

console.log("== invalid word ==");
const g5 = new Game({ grid: gridCat, rng: makeRng(4) });
g5.select(0); g5.select(1); g5.select(5); // "CAF" — not in list
const bad = g5.submit();
check("CAF rejected as not-a-word", bad.ok === false && bad.reason === "not-a-word");
check("score unchanged after invalid", g5.score === 0);
check("grid unchanged after invalid", g5.grid.join("") === gridCat.join(""));

console.log("== repeated letters ==");
// "SEE" needs two E tiles: place E at 0 and 1, S at 5 (adjacent to 1? 5 is below 0; path 0->1->6? Use grid: row0 S E E ...
const gridSee = ["S","E","E","A","B","C","D","F","G","H","I","J","K","L","M","N","O","P","Q","R","T","U","V","W","X"];
const g6 = new Game({ grid: gridSee, rng: makeRng(5) });
g6.select(0); g6.select(1); g6.select(2); // S-E-E, all adjacent in a row
check("SEE spelled with two E tiles", g6.currentWord() === "SEE");
const seeRes = g6.submit();
check("SEE accepted", seeRes.ok === true, seeRes);

console.log("== furnace / FORGED ==");
const g7 = new Game({ grid: gridCat, rng: makeRng(6) });
g7.furnace = 99; // one more heat point arms the forge
g7.select(0); g7.select(1); g7.select(2);
const r1 = g7.submit(); // CAT heat 5 -> furnace 99+5=104 -> armed, overflow 4
check("furnace armed after crossing 100", g7.forgedArmed === true, g7.furnace);
check("overflow heat kept (104-100=4)", g7.furnace === 4, g7.furnace);
check("first word NOT doubled (forge arms for the NEXT word)", r1.points === 5, r1.points);
// Forge a second word on the refilled grid via the finder.
const found = g7.findPlayableWord();
if (found) {
  found.path.forEach((i) => g7.select(i));
  const r2 = g7.submit();
  check("forged word accepted", r2.ok === true, r2);
  check("forged word scored x2", r2.forged === true && r2.points % 2 === 0, r2);
  check("forge disarmed after use", g7.forgedArmed === false);
} else {
  check("finder found a word on refilled grid", false);
}

console.log("== length + streak bonuses ==");
check("length bonus 4 -> 2", lengthBonus(4) === 2);
check("length bonus 5 -> 5", lengthBonus(5) === 5);
check("length bonus 6 -> 10", lengthBonus(6) === 10);
check("length bonus 8 -> 20", lengthBonus(8) === 20);
// Streak bonus: second consecutive valid word gets +2.
const g8 = new Game({ grid: gridCat, rng: makeRng(8) });
g8.select(0); g8.select(1); g8.select(2); g8.submit(); // CAT, streak 1
const f2 = g8.findPlayableWord();
if (f2) {
  f2.path.forEach((i) => g8.select(i));
  const r = g8.submit();
  const base = f2.word.split("").reduce((s, ch) => s + ({A:1,B:3,C:3,D:2,E:1,F:4,G:2,H:4,I:1,J:8,K:5,L:1,M:3,N:1,O:1,P:3,Q:10,R:1,S:1,T:1,U:1,V:4,W:4,X:8,Y:4,Z:10}[ch] || 1), 0);
  const expected = base + lengthBonus(f2.word.length) + 2; // streak bonus +2
  check("second word gets +2 streak bonus", r.points === expected, { word: f2.word, points: r.points, expected });
} else {
  check("finder found a second word", false);
}

console.log("== timer / game over ==");
const g9 = new Game({ rng: makeRng(9) });
check("tick reduces time", g9.tick(10) === false && g9.timeLeft === 80);
check("tick to zero ends game", g9.tick(80) === true && g9.status === "over");
check("select after game over rejected", g9.select(0) === false);
check("submit after game over rejected", g9.submit().ok === false && g9.submit().reason === "game-over");
check("stats report status over", g9.stats().status === "over");

console.log("== dead board + forged count ==");
// A board of Q's has no playable word at all.
const deadGrid = new Array(25).fill("Q");
const gDead = new Game({ grid: deadGrid, rng: makeRng(11) });
check("all-Q board has no playable word", gDead.findPlayableWord() === null);
gDead._meltAndRefill([0, 1, 2]);
check("dead board revived after melt/refill", gDead.findPlayableWord() !== null);
// Fresh boards always start playable.
let freshPlayable = true;
for (let s = 1; s <= 20; s++) {
  if (new Game({ rng: makeRng(s) }).findPlayableWord() === null) freshPlayable = false;
}
check("20 fresh boards all have a playable word", freshPlayable === true);
// forgedCount tracks x2 words.
const g10 = new Game({ grid: gridCat, rng: makeRng(12) });
check("forgedCount starts at 0", g10.forgedCount === 0 && g10.stats().forged === 0);
g10.furnace = 99;
g10.select(0); g10.select(1); g10.select(2);
g10.submit(); // CAT arms the forge; not itself doubled
check("arming word does not count as forged", g10.forgedCount === 0);
const f3 = g10.findPlayableWord();
if (f3) {
  f3.path.forEach((i) => g10.select(i));
  const r3 = g10.submit();
  check("forged word counted", r3.forged === true && g10.forgedCount === 1, r3);
  check("stats report forged count", g10.stats().forged === 1);
} else {
  check("finder found a word to forge", false);
}

console.log("== full simulated playthrough ==");
let totalScore = 0, totalWords = 0, forgedCount = 0, rounds = 0;
for (let seed = 100; seed < 105; seed++) {
  const game = new Game({ rng: makeRng(seed) });
  let guard = 0;
  while (game.status === "playing" && guard < 500) {
    guard++;
    const play = game.findPlayableWord();
    if (!play) break; // no word on this board (rare) — stop this round
    play.path.forEach((i) => game.select(i));
    const r = game.submit();
    if (!r.ok) { console.log("  unexpected reject", r); break; }
    if (r.forged) forgedCount++;
    game.tick(2.5); // each forged word "costs" ~2.5s of thinking
  }
  rounds++;
  totalWords += game.wordsFound.length;
  totalScore += game.score;
  check("round " + (seed - 99) + ": game ended, score " + game.score + ", words " + game.wordsFound.length,
    game.status === "over" && game.score > 0 && game.wordsFound.length > 0);
  check("round " + (seed - 99) + ": grid stayed 25 tiles", game.grid.length === 25);
}
console.log("  simulated totals: " + rounds + " rounds, " + totalWords + " words, " + totalScore + " points, " + forgedCount + " forged words");
check("simulated play produced forged words", forgedCount > 0, forgedCount);

console.log("\n" + passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
