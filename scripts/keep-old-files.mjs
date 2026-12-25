// Runs after `next build`: the new release also serves the scripts and styles
// of the last releases. A page fetched just before the release, or a tab that
// is still open, asks for these names, and the build has deleted them.
//
// They wait in .next/cache, which `next build` leaves alone and Vercel hands
// to the next build. Their names contain a hash of the content, so releases
// do not get in each other's way. Without the cache nothing is kept.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const RELEASES = 10; // this one included; about 2 MB each

const dist = process.argv[2] ?? '.next';
const served = join(dist, 'static');
const store = join(dist, 'cache', 'releases');
const id = readFileSync(join(dist, 'BUILD_ID'), 'utf8').trim();

mkdirSync(store, { recursive: true });
// Folders are called <time>-<build id>.
const time = (name) => Number(name.split('-', 1)[0]);
const buildId = (name) => name.slice(name.indexOf('-') + 1);
// On a second run the served folder already contains the older files.
if (!readdirSync(store).some((name) => buildId(name) === id)) {
  cpSync(served, join(store, `${Date.now()}-${id}`), { recursive: true });
}

const newestFirst = readdirSync(store).sort((a, b) => time(b) - time(a));
for (const name of newestFirst.splice(RELEASES)) rmSync(join(store, name), { recursive: true });
for (const name of newestFirst) {
  cpSync(join(store, name), served, { recursive: true, force: false });
}
console.log(`keep-old-files: serving the files of ${newestFirst.length} release(s)`);
