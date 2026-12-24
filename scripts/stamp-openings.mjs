// Writes the `epd` column of public/openings/*.tsv: the position each line
// ends in. The browser used to replay all lines to get it, which froze the
// review page for seconds. Run after editing the opening data:
//
//   node scripts/stamp-openings.mjs

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'openings');
for (const file of readdirSync(dir).filter((f) => f.endsWith('.tsv'))) {
  const [, ...rows] = readFileSync(join(dir, file), 'utf8').trimEnd().split(/\r?\n/);
  const stamped = rows.map((row) => {
    const [eco, name, pgn] = row.split('\t');
    const chess = new Chess();
    chess.loadPgn(pgn);
    return [eco, name, pgn, chess.fen().split(' ').slice(0, 4).join(' ')].join('\t');
  });
  writeFileSync(join(dir, file), ['eco\tname\tpgn\tepd', ...stamped, ''].join('\n'));
  console.log(`${file}: ${stamped.length} lines`);
}
