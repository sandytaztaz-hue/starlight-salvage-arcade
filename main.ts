/* main.ts — entrypoint for STARLIGHT SALVAGE: Kessa's Last Run.
   Copies game/ and screenshots/ from beside this file into the output
   directory (MAKEFUN_OUTPUT_DIR, or /output), then writes
   /output/dossier.json with buildDossier from vendor/makefun-game.ts.
   Never wipes the output directory: mkdir recursive only.
   Node 22+, stdlib only. */
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

try {
  const dossier = buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`DossierError: ${err.message} (limit: ${err.limit ?? 'none'})`);
    process.exit(1);
  }
  throw err;
}
