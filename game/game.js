// WORD FOUNDRY — pure game logic (no DOM, no network).
// A 5x5 letter grid. Click adjacent tiles (incl. diagonals) to spell a word.
// A valid word MELTS its tiles: they vanish, the column collapses, fresh
// letters fall in from above. Rare letters stoke the FURNACE; at 100 heat the
// next valid word is FORGED for double points. 90 seconds on the clock.
//
// Works in a browser (window.WordFoundry) and in Node (module.exports).

(function (root) {
  "use strict";

  var WORDS = root.WORD_LIST;
  if (!WORDS && typeof require === "function") {
    try { WORDS = require("./words.js").WORD_LIST; } catch (e) { WORDS = []; }
  }

  var WORD_SET = {};
  for (var wi = 0; wi < WORDS.length; wi++) WORD_SET[WORDS[wi]] = true;

  var SIZE = 5;               // grid is SIZE x SIZE
  var CELLS = SIZE * SIZE;    // 25
  var GAME_SECONDS = 90;
  var MIN_WORD = 3;
  var FORGE_AT = 100;         // furnace heat needed to arm a FORGED word
  var VOWELS = "AEIOU";

  // Scrabble-style letter values (also the furnace heat each letter gives).
  var LETTER_VALUES = {
    A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5,
    L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4,
    W: 4, X: 8, Y: 4, Z: 10
  };

  // English letter frequency, as a weighted bag (one draw = one letter).
  var LETTER_BAG =
    "AAAAAAAAABBCCDDDDEEEEEEEEEEEEFFGGGHHIIIII" +
    "IIIIJKLLLLMMNNNNNNOOOOOOOOPPQRRRRRRSSSSTTTTTTUUUVVWWXYYZ";

  function rowOf(idx) { return Math.floor(idx / SIZE); }
  function colOf(idx) { return idx % SIZE; }

  function adjacent(a, b) {
    var dr = Math.abs(rowOf(a) - rowOf(b));
    var dc = Math.abs(colOf(a) - colOf(b));
    return a !== b && dr <= 1 && dc <= 1;
  }

  function lengthBonus(len) {
    if (len >= 8) return 20;
    if (len === 7) return 15;
    if (len === 6) return 10;
    if (len === 5) return 5;
    if (len === 4) return 2;
    return 0;
  }

  // Game -------------------------------------------------------------------

  function Game(options) {
    options = options || {};
    // rng: function returning [0,1). Injectable so tests can be deterministic.
    this.rng = options.rng || Math.random;
    this.grid = options.grid ? options.grid.slice() : this._freshGrid();
    this.selected = [];          // indices, in tap order
    this.score = 0;
    this.streak = 0;             // consecutive valid words
    this.bestStreak = 0;
    this.furnace = 0;            // 0..FORGE_AT
    this.forgedArmed = false;    // next valid word scores x2
    this.wordsFound = [];        // { word, points, forged }
    this.bestWord = null;        // { word, points }
    this.timeLeft = GAME_SECONDS;
    this.status = "playing";     // "playing" | "over"
    this.lastResult = null;      // last submit outcome, for the UI
    this.melted = [];            // indices melted by the last valid word
  }

  Game.prototype._randomLetter = function () {
    var bag = LETTER_BAG;
    return bag[Math.floor(this.rng() * bag.length)];
  };

  Game.prototype._freshGrid = function () {
    var grid = [];
    var vowels = 0;
    var i;
    for (i = 0; i < CELLS; i++) {
      var letter = this._randomLetter();
      if (VOWELS.indexOf(letter) !== -1) vowels++;
      grid.push(letter);
    }
    // A grid starved of vowels is unplayable: swap consonants until we have
    // at least 8 vowels on the board.
    var guard = 0;
    while (vowels < 8 && guard < 40) {
      guard++;
      var idx = Math.floor(this.rng() * CELLS);
      if (VOWELS.indexOf(grid[idx]) === -1) {
        grid[idx] = VOWELS[Math.floor(this.rng() * VOWELS.length)];
        vowels++;
      }
    }
    return grid;
  };

  Game.prototype.currentWord = function () {
    var word = "";
    for (var i = 0; i < this.selected.length; i++) {
      word += this.grid[this.selected[i]];
    }
    return word;
  };

  // Tap a tile. Returns true when the tap changed the selection.
  Game.prototype.select = function (idx) {
    if (this.status !== "playing") return false;
    if (idx < 0 || idx >= CELLS) return false;
    var pos = this.selected.indexOf(idx);
    if (pos !== -1) {
      // Tapping the last tile of the chain undoes it; tapping an earlier
      // tile does nothing (the chain must stay one unbroken path).
      if (pos === this.selected.length - 1) {
        this.selected.pop();
        return true;
      }
      return false;
    }
    if (this.selected.length > 0) {
      var last = this.selected[this.selected.length - 1];
      if (!adjacent(last, idx)) return false;
    }
    this.selected.push(idx);
    return true;
  };

  Game.prototype.clearSelection = function () {
    this.selected = [];
  };

  Game.prototype.undoLast = function () {
    this.selected.pop();
  };

  // Submit the current chain as a word.
  // Returns { ok, reason?, word?, points?, forged?, heatGained? }.
  Game.prototype.submit = function () {
    if (this.status !== "playing") {
      return { ok: false, reason: "game-over", word: this.currentWord() };
    }
    var word = this.currentWord();
    if (word.length === 0) {
      return { ok: false, reason: "empty", word: word };
    }
    if (word.length < MIN_WORD) {
      this.streak = 0;
      this.selected = [];
      this.lastResult = { ok: false, reason: "too-short", word: word };
      return this.lastResult;
    }
    if (!WORD_SET[word]) {
      this.streak = 0;
      this.selected = [];
      this.lastResult = { ok: false, reason: "not-a-word", word: word };
      return this.lastResult;
    }

    // Valid word: score it.
    var base = 0;
    var heatGained = 0;
    var i;
    for (i = 0; i < word.length; i++) {
      var v = LETTER_VALUES[word[i]] || 1;
      base += v;
      heatGained += v;
    }
    var streakBonus = Math.min(this.streak, 5) * 2;
    var points = base + lengthBonus(word.length) + streakBonus;
    var forged = this.forgedArmed;
    if (forged) points *= 2;

    this.score += points;
    this.streak++;
    if (this.streak > this.bestStreak) this.bestStreak = this.streak;

    // Stoke the furnace with this word's heat.
    this.forgedArmed = false;
    this.furnace += heatGained;
    if (this.furnace >= FORGE_AT) {
      this.furnace -= FORGE_AT;
      this.forgedArmed = true;
    }

    var entry = { word: word, points: points, forged: forged };
    this.wordsFound.push(entry);
    if (!this.bestWord || points > this.bestWord.points) {
      this.bestWord = { word: word, points: points };
    }

    // Melt the used tiles, then let the columns collapse and refill.
    this.melted = this.selected.slice();
    this._meltAndRefill(this.selected);
    this.selected = [];

    this.lastResult = {
      ok: true, word: word, points: points, forged: forged,
      heatGained: heatGained, streak: this.streak
    };
    return this.lastResult;
  };

  // Remove the given cells; each column collapses downward and fresh random
  // letters fall in at the top. The grid always stays SIZE x SIZE.
  Game.prototype._meltAndRefill = function (cells) {
    var removed = {};
    var i, r, c;
    for (i = 0; i < cells.length; i++) removed[cells[i]] = true;
    for (c = 0; c < SIZE; c++) {
      var kept = [];
      for (r = SIZE - 1; r >= 0; r--) {
        var idx = r * SIZE + c;
        if (!removed[idx]) kept.push(this.grid[idx]);
      }
      // kept is bottom-up; new letters join at the top end.
      while (kept.length < SIZE) kept.push(this._randomLetter());
      // kept is bottom-up; write it back top-down.
      for (r = 0; r < SIZE; r++) {
        this.grid[r * SIZE + c] = kept[SIZE - 1 - r];
      }
    }
  };

  // Advance the clock by dt seconds. Returns true when the game just ended.
  Game.prototype.tick = function (dt) {
    if (this.status !== "playing") return false;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.status = "over";
      this.selected = [];
      return true;
    }
    return false;
  };

  Game.prototype.longestWord = function () {
    var best = null;
    for (var i = 0; i < this.wordsFound.length; i++) {
      var w = this.wordsFound[i].word;
      if (!best || w.length > best.length) best = w;
    }
    return best;
  };

  Game.prototype.stats = function () {
    return {
      score: this.score,
      words: this.wordsFound.length,
      bestWord: this.bestWord,
      longestWord: this.longestWord(),
      bestStreak: this.bestStreak,
      furnace: this.furnace,
      forgedArmed: this.forgedArmed,
      timeLeft: Math.ceil(this.timeLeft),
      status: this.status
    };
  };

  // Find one playable word on the current grid (depth-first search over
  // adjacent chains). Used by tests to simulate real play. Returns
  // { word, path } or null.
  Game.prototype.findPlayableWord = function () {
    var self = this;
    var visited = {};
    function dfs(idx, word, path) {
      if (word.length >= MIN_WORD && WORD_SET[word]) {
        return { word: word, path: path.slice() };
      }
      if (word.length >= 8) return null;
      var r = rowOf(idx), c = colOf(idx);
      for (var dr = -1; dr <= 1; dr++) {
        for (var dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          var nr = r + dr, nc = c + dc;
          if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) continue;
          var nidx = nr * SIZE + nc;
          if (visited[nidx]) continue;
          visited[nidx] = true;
          path.push(nidx);
          var found = dfs(nidx, word + self.grid[nidx], path);
          if (found) return found;
          path.pop();
          delete visited[nidx];
        }
      }
      return null;
    }
    for (var start = 0; start < CELLS; start++) {
      visited = {};
      visited[start] = true;
      var found = dfs(start, this.grid[start], [start]);
      if (found) return found;
    }
    return null;
  };

  var api = {
    Game: Game,
    WORD_SET: WORD_SET,
    WORD_LIST: WORDS,
    LETTER_VALUES: LETTER_VALUES,
    SIZE: SIZE,
    GAME_SECONDS: GAME_SECONDS,
    FORGE_AT: FORGE_AT,
    adjacent: adjacent,
    lengthBonus: lengthBonus
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.WordFoundry = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
