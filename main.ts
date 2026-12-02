// Word Foundry — make.fun entrypoint (harness program/v1, Node 22, stdlib only).
//
// The game is plain static files under game/ (index.html + game.js + words.js
// + ui.js, no build step, no network) and the screenshots under screenshots/.
// This entrypoint copies both into the grader's output directory and writes
// /output/dossier.json with the vendored make.fun library, so the judge can
// open the game and read its summary.
//
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// (outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps for a game entry: at most 4 screenshots of 256 KiB each,
// at most 993 files / 48 MiB under game/, no game/ path over 1000 bytes, and
// the dossier text itself capped at 160 KiB. Word Foundry sits far inside
// every cap (4 small files, ~45 KiB; 3 screenshots), so buildDossier's only
// real job here is to refuse loudly if a file ever goes missing or oversize.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) {
    // buildDossier stops at its first refusal; print it and exit non-zero.
    // The grader keeps a run's output, so a local run (above) is where this
    // is read before submitting.
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
