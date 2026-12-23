// BotArena entry program (Node 22, standard library only).
// The app is this directory's game/ folder: plain static files (index.html,
// style.css, classic scripts under src/) that a desktop browser opens offline
// with no build step and no network request. This program hands it in: it
// copies game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json with the vendored make.fun library, unchanged.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the app: node serve.ts   (then open the printed localhost URL)

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { closeSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's caps: dossier source text, screenshot count/size, game tree size.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('BotArena: game/, screenshots/ and dossier.json written to ' + out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; list every problem found locally
  // so a local run shows all fixes at once, then exit non-zero.
  const problems = collectDossierProblems(out, caps);
  console.error('main.ts: no dossier.json written: ' + err.message);
  for (const problem of problems) console.error('  ' + problem);
  process.exitCode = 1;
}

/** Every cap/rule problem in the copied output, one line each. */
function collectDossierProblems(dir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  let entries = 0;
  let totalBytes = 0;
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop() as string;
    let listing;
    try {
      listing = readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true });
    } catch {
      problems.push('game/' + rel + ' cannot be read');
      continue;
    }
    for (const entry of listing) {
      const path = rel === '' ? entry.name : rel + '/' + entry.name;
      entries++;
      if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? 1000)) {
        problems.push('game/' + path + ' path is over the byte cap');
      }
      const stat = lstatSync(join(gameDir, path));
      if (stat.isDirectory()) stack.push(path);
      else if (stat.isFile()) totalBytes += stat.size;
      else problems.push('game/' + path + ' is a link or special file');
    }
  }
  if (entries > (caps.game_max_files ?? 993)) {
    problems.push('game/ has ' + entries + ' entries (max ' + caps.game_max_files + ')');
  }
  if (totalBytes > (caps.game_max_bytes ?? 50331648)) {
    problems.push('game/ files total ' + totalBytes + ' bytes (over cap)');
  }
  const indexPath = join(gameDir, 'index.html');
  if (!existsSync(indexPath)) problems.push('game/index.html is missing');
  else if (lstatSync(indexPath).size > 1048576) problems.push('game/index.html is over 1 MiB');

  const shotsDir = join(dir, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort()
    : [];
  const maxShots = caps.screenshots?.max ?? 4;
  const maxShotBytes = caps.screenshots?.max_bytes ?? 262144;
  if (shots.length === 0) problems.push('screenshots/ holds no image');
  if (shots.length > maxShots) problems.push('screenshots/ has ' + shots.length + ' files (max ' + maxShots + ')');
  for (const name of shots) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push('screenshots/' + name + ' has an invalid name');
    }
    const size = lstatSync(path).size;
    if (size > maxShotBytes) problems.push('screenshots/' + name + ' is ' + size + ' bytes (max ' + maxShotBytes + ')');
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try { readSync(fd, head, 0, 8, 0); } finally { closeSync(fd); }
    const isPng = head.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) problems.push('screenshots/' + name + ' is neither PNG nor JPEG');
  }
  return problems;
}
