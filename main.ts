// Aurora Drift — hand-in program (Node 22, standard library only).
//
// The game is this repository's game/ folder: plain static files a desktop
// browser loads offline (game/index.html plus its ES modules, no library,
// no network request). This program copies game/ and screenshots/ to the
// output directory and writes dossier.json — the summary the judge reads —
// with the vendored make.fun library, exactly as the scorer rebuilds it.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally: node serve.ts  then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty family: the dossier text is capped at
// 160 KiB; screenshots at most 4 files of 256 KiB; game/ at most 993
// entries and 48 MiB (the grader caps all of /output at 1000 entries).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log('dossier.json written (' + dossier.length + ' bytes): game/ and screenshots/ handed in.');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // The grader keeps a run's output from us, so say everything fixable here:
  // the library's own refusal, plus a plain listing of the usual suspects.
  console.error('dossier refused: ' + err.message);
  const shotsDir = join(out, 'screenshots');
  if (existsSync(shotsDir)) {
    for (const name of readdirSync(shotsDir)) {
      const size = statSync(join(shotsDir, name)).size;
      if (size > caps.screenshots.max_bytes) {
        console.error('  screenshots/' + name + ' is ' + size + ' bytes, over the ' + caps.screenshots.max_bytes + ' cap');
      }
    }
    const count = readdirSync(shotsDir).length;
    if (count > caps.screenshots.max) console.error('  screenshots/ holds ' + count + ' files, over the max of ' + caps.screenshots.max);
    if (count < 3) console.error('  screenshots/ holds ' + count + ' files; the bounty needs 3 or 4');
  }
  if (!existsSync(join(out, 'game', 'index.html'))) console.error('  game/index.html is missing');
  process.exitCode = 1;
}
