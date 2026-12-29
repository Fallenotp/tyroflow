// Many random runs of saving-world.mjs. node test/saving-many.mjs <first seed> <how many> [an older version from fixtures/older-saving]
import { fileURLToPath } from 'node:url';
import { world } from './saving-world.mjs';
const [first, many, version] = process.argv.slice(2), found = new Map(); let changes = 0; const t = Date.now(), places = {};
const recordTs = version && fileURLToPath(new URL(`./fixtures/older-saving/${version}.txt`, import.meta.url));
for (let seed = +first; seed < +first + +many; seed++) {
  let got; try { got = await world({ seed, ...(recordTs ? { recordTs } : {}), newHelper: version !== '4347137' }); } catch (e) { got = { place: '?', changes: 0, faults: new Map([['the run itself broke', String(e.stack).split('\n').slice(0, 3).join(' ')]]) }; }
  changes += got.changes; places[got.place] = (places[got.place] || 0) + 1;
  for (const [what, more] of got.faults) { const key = `${got.place}: ${what}`, f = found.get(key) || { times: 0, seed, more }; f.times++; found.set(key, f); }
}
console.log(`${version || 'this version'}: ${many} runs from ${first}, ${changes} changes, ${JSON.stringify(places)}, ${Math.round((Date.now() - t) / 1000)} s, ${found.size ? `${found.size} KINDS OF FAULT` : 'NO FAULT'}`);
for (const [what, f] of [...found].sort((a, b) => b[1].times - a[1].times)) console.log(`  ${String(f.times).padStart(4)} x ${what} (seed ${f.seed}: ${f.more.slice(0, version ? 90 : 420)})`);
process.exitCode = found.size ? 1 : 0;
