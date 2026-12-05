// Aurora Drift — the hand-in program (Node 22, standard library only).
//
// The entry is the game/ folder: static files a browser opens offline
// (game/index.html plus its ES modules; no library, no network —
// keyboard, mouse and touch all fly the same ship). This program
// stages game/ and screenshots/ into the output directory and writes
// dossier.json — the document the judge reads — through the vendored
// make.fun library, byte for byte the way the scorer rebuilds it.
// Second voyage: station contracts, per-station trade prices, a
// 24-fragment lore codex, striker and warden drones, three
// difficulties and rerollable Expanse seeds join the chart.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally: node serve.ts  then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps the scorer applies to this bounty family: dossier text at most
// 160 KiB; at most 4 screenshots of 256 KiB; game/ at most 993
// entries and 48 MiB (the grader caps all of /output at 1000 entries).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function stageFiles(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  if (existsSync(join(repoDir, 'screenshots'))) {
    cpSync(join(repoDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
  }
}

// When the library refuses the dossier, name every fixable cause:
// the grader's output stays hidden from us, so this is our one
// chance to say what to repair.
function explainRefusal(err: DossierError): void {
  console.error('dossier refused: ' + err.message);
  const shotsDir = join(outputDir, 'screenshots');
  if (existsSync(shotsDir)) {
    const names = readdirSync(shotsDir);
    for (const name of names) {
      const size = statSync(join(shotsDir, name)).size;
      if (size > caps.screenshots.max_bytes) {
        console.error('  screenshots/' + name + ' is ' + size + ' bytes, over the ' + caps.screenshots.max_bytes + ' cap');
      }
    }
    if (names.length > caps.screenshots.max) {
      console.error('  screenshots/ holds ' + names.length + ' files, over the max of ' + caps.screenshots.max);
    }
    if (names.length < 3) {
      console.error('  screenshots/ holds ' + names.length + ' files; the bounty needs 3 or 4');
    }
  }
  if (!existsSync(join(outputDir, 'game', 'index.html'))) {
    console.error('  game/index.html is missing');
  }
}

stageFiles();
try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log('dossier.json written (' + dossier.length + ' bytes): game/ and screenshots/ handed in.');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  explainRefusal(err);
  process.exitCode = 1;
}
