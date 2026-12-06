// Aurora Drift hand-in (Node 22, built-in modules only).
//
// What gets judged is the static game in game/: an offline browser game
// with no dependencies and no network calls — fly, scan, land the rover,
// read the lore codex, and light the Beacon. This program stages game/
// and screenshots/ into the output folder, then asks the vendored
// make.fun library to summarise them into dossier.json — the same
// summary the scorer rebuilds when it re-runs this file, byte for byte.
//
// Try it:  MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it: node serve.ts, then http://localhost:8080

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Intake limits for this bounty family. The dossier's text section may
// hold 160 KiB; at most four screenshots of 256 KiB each; the game tree
// at most 993 entries and 48 MiB in total.
const limits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function stageFolder(name: string): void {
  const from = join(repoRoot, name);
  const to = join(outDir, name);
  mkdirSync(to, { recursive: true });
  if (existsSync(from)) cpSync(from, to, { recursive: true });
}

mkdirSync(outDir, { recursive: true });
stageFolder('game');
stageFolder('screenshots');

try {
  const dossier = buildDossier(outDir, limits);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log('Hand-in ready: dossier.json is ' + dossier.length + ' bytes.');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // The grader hides its console from us, so report every fixable cause:
  // the library's refusal, then the usual suspects by name and size.
  console.error('The dossier library refused this hand-in: ' + err.message);
  const shotsDir = join(outDir, 'screenshots');
  if (existsSync(shotsDir)) {
    const names = readdirSync(shotsDir);
    for (const name of names) {
      const bytes = statSync(join(shotsDir, name)).size;
      if (bytes > limits.screenshots.max_bytes) {
        console.error('  screenshots/' + name + ' weighs ' + bytes + ' bytes; the cap is ' + limits.screenshots.max_bytes);
      }
    }
    if (names.length > limits.screenshots.max) console.error('  screenshots/ holds ' + names.length + ' files; at most ' + limits.screenshots.max + ' allowed');
    if (names.length < 3) console.error('  screenshots/ holds ' + names.length + ' files; the bounty asks for 3 or 4');
  }
  if (!existsSync(join(outDir, 'game', 'index.html'))) console.error('  game/index.html never arrived in the output');
  process.exitCode = 1;
}
