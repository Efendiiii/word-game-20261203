// WORD FOUNDRY — browser UI. Wires the pure logic in game.js to the DOM.
// No network, no assets: sounds are tiny WebAudio blips, visuals are CSS.

(function () {
  "use strict";

  var WF = window.WordFoundry;
  var game = new WF.Game();

  var gridEl = document.getElementById("grid");
  var wordEl = document.getElementById("current-word");
  var scoreEl = document.getElementById("score");
  var timeEl = document.getElementById("time");
  var furnaceFill = document.getElementById("furnace-fill");
  var furnaceLabel = document.getElementById("furnace-label");
  var streakEl = document.getElementById("streak");
  var messageEl = document.getElementById("message");
  var foundEl = document.getElementById("found-list");
  var forgeBtn = document.getElementById("forge-btn");
  var clearBtn = document.getElementById("clear-btn");
  var hintBtn = document.getElementById("hint-btn");
  var soundBtn = document.getElementById("sound-btn");
  var overEl = document.getElementById("game-over");
  var finalScoreEl = document.getElementById("final-score");
  var finalStatsEl = document.getElementById("final-stats");
  var againBtn = document.getElementById("again-btn");

  var soundOn = true;
  var audioCtx = null;
  var timerId = null;
  var lastTick = 0;

  // --- sound ---------------------------------------------------------------
  function beep(freq, dur, type, vol) {
    if (!soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = type || "sine";
      osc.frequency.value = freq;
      gain.gain.value = vol || 0.08;
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch (e) { /* audio is a garnish; never break the game */ }
  }
  function soundSelect() { beep(520, 0.06, "triangle", 0.05); }
  function soundValid() { beep(660, 0.09, "sine", 0.09); setTimeout(function () { beep(880, 0.12, "sine", 0.09); }, 70); }
  function soundInvalid() { beep(160, 0.15, "sawtooth", 0.05); }
  function soundForge() { beep(520, 0.1, "square", 0.06); setTimeout(function () { beep(780, 0.1, "square", 0.06); }, 90); setTimeout(function () { beep(1040, 0.18, "square", 0.06); }, 180); }

  // --- rendering -----------------------------------------------------------
  function buildGrid() {
    gridEl.innerHTML = "";
    for (var i = 0; i < game.grid.length; i++) {
      var tile = document.createElement("button");
      tile.className = "tile";
      tile.type = "button";
      tile.dataset.idx = i;
      tile.textContent = game.grid[i];
      tile.addEventListener("click", onTileClick);
      gridEl.appendChild(tile);
    }
  }

  function render() {
    var tiles = gridEl.children;
    for (var i = 0; i < tiles.length; i++) {
      var tile = tiles[i];
      tile.textContent = game.grid[i];
      tile.classList.toggle("selected", game.selected.indexOf(i) !== -1);
      tile.classList.toggle("last", game.selected.length > 0 && game.selected[game.selected.length - 1] === i);
      tile.classList.toggle("hot", WF.LETTER_VALUES[game.grid[i]] >= 4);
    }
    var word = game.currentWord();
    wordEl.textContent = word || "Tap letters to spell a word";
    wordEl.classList.toggle("empty", word.length === 0);
    scoreEl.textContent = game.score;
    timeEl.textContent = Math.ceil(game.timeLeft) + "s";
    timeEl.classList.toggle("urgent", game.timeLeft <= 15);
    streakEl.textContent = "x" + game.streak;
    furnaceFill.style.width = Math.min(100, (game.furnace / WF.FORGE_AT) * 100) + "%";
    furnaceLabel.textContent = game.forgedArmed
      ? "FORGED! Next word scores x2"
      : "Furnace " + game.furnace + "/" + WF.FORGE_AT;
    furnaceFill.classList.toggle("armed", game.forgedArmed);
    forgeBtn.disabled = word.length === 0 || game.status !== "playing";
    clearBtn.disabled = word.length === 0;
    hintBtn.disabled = game.status !== "playing";
  }

  function renderFound() {
    foundEl.innerHTML = "";
    var words = game.wordsFound.slice(-8).reverse();
    if (words.length === 0) {
      var li = document.createElement("li");
      li.className = "none";
      li.textContent = "No words forged yet.";
      foundEl.appendChild(li);
      return;
    }
    words.forEach(function (entry) {
      var item = document.createElement("li");
      item.textContent = entry.word + "  +" + entry.points + (entry.forged ? "  FORGED x2" : "");
      if (entry.forged) item.classList.add("forged");
      foundEl.appendChild(item);
    });
  }

  function flashTiles(indices, cls) {
    indices.forEach(function (idx) {
      var tile = gridEl.children[idx];
      if (tile) tile.classList.add(cls);
    });
    setTimeout(function () {
      indices.forEach(function (idx) {
        var tile = gridEl.children[idx];
        if (tile) tile.classList.remove(cls);
      });
    }, 450);
  }

  function showMessage(text, kind) {
    messageEl.textContent = text;
    messageEl.className = "message " + (kind || "");
  }

  // --- actions -------------------------------------------------------------
  function onTileClick(ev) {
    if (game.status !== "playing") return;
    var idx = parseInt(ev.currentTarget.dataset.idx, 10);
    if (game.select(idx)) {
      soundSelect();
      showMessage("", "");
      render();
    }
  }

  function onForge() {
    if (game.status !== "playing") return;
    var used = game.selected.slice();
    var result = game.submit();
    if (result.ok) {
      if (result.forged) { soundForge(); showMessage(result.word + " FORGED! +" + result.points + " points (x2)", "good forged-msg"); }
      else { soundValid(); showMessage(result.word + "  +" + result.points + " points", "good"); }
      flashTiles(used, "melted");
      renderFound();
    } else {
      soundInvalid();
      if (result.reason === "too-short") showMessage('"' + result.word + '" is too short — words need at least 3 letters.', "bad");
      else if (result.reason === "not-a-word") showMessage('"' + result.word + '" is not in the foundry wordbook.', "bad");
      else if (result.reason === "empty") showMessage("Tap some letters first.", "bad");
      flashTiles(used, "shake");
    }
    render();
  }

  function onClear() {
    game.clearSelection();
    showMessage("", "");
    render();
  }

  // Hint: highlight one playable word's path (the word itself stays
  // hidden — the player still has to read the letters). Free to use;
  // it never changes the board.
  function onHint() {
    if (game.status !== "playing") return;
    var found = game.findPlayableWord();
    if (!found) {
      showMessage("No word on this board — forge anything to melt tiles!", "bad");
      return;
    }
    flashTiles(found.path, "hint");
    showMessage("Hint: a " + found.word.length + "-letter word is hiding on the board.", "");
  }

  function endGame() {
    clearInterval(timerId);
    var stats = game.stats();
    finalScoreEl.textContent = stats.score;
    finalStatsEl.innerHTML =
      "<li>Words forged: <b>" + stats.words + "</b></li>" +
      "<li>Best word: <b>" + (stats.bestWord ? stats.bestWord.word + " (+" + stats.bestWord.points + ")" : "—") + "</b></li>" +
      "<li>Longest word: <b>" + (stats.longestWord || "—") + "</b></li>" +
      "<li>Best streak: <b>" + stats.bestStreak + "</b></li>" +
      "<li>FORGED words (x2): <b>" + stats.forged + "</b></li>";
    overEl.classList.remove("hidden");
    showMessage("Time! The furnace cools.", "");
    render();
  }

  function startTimer() {
    clearInterval(timerId);
    lastTick = Date.now();
    timerId = setInterval(function () {
      var now = Date.now();
      var dt = (now - lastTick) / 1000;
      lastTick = now;
      if (game.tick(dt)) endGame();
      timeEl.textContent = Math.ceil(game.timeLeft) + "s";
      timeEl.classList.toggle("urgent", game.timeLeft <= 15);
    }, 100);
  }

  function newGame() {
    game = new WF.Game();
    overEl.classList.add("hidden");
    buildGrid();
    renderFound();
    showMessage("90 seconds — forge as many words as you can!", "");
    render();
    startTimer();
  }

  // --- events --------------------------------------------------------------
  forgeBtn.addEventListener("click", onForge);
  clearBtn.addEventListener("click", onClear);
  hintBtn.addEventListener("click", onHint);
  againBtn.addEventListener("click", newGame);
  soundBtn.addEventListener("click", function () {
    soundOn = !soundOn;
    soundBtn.textContent = soundOn ? "Sound: on" : "Sound: off";
  });
  document.addEventListener("keydown", function (ev) {
    if (game.status !== "playing") return;
    if (ev.key === "Enter") { onForge(); }
    else if (ev.key === "Backspace") { game.undoLast(); render(); ev.preventDefault(); }
    else if (ev.key === "Escape") { onClear(); }
  });

  // --- boot ----------------------------------------------------------------
  buildGrid();
  renderFound();
  showMessage("90 seconds — forge as many words as you can!", "");
  render();
  startTimer();
})();
