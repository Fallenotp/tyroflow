// What always holds when Tyroflow saves (docs/saving.md), in many random runs: two devices, several open pages each, slow and lost answers,
// a full disk, a full device, plans switched in the middle, closing and coming back. The first number is another one each time. A run that
// failed once is kept in saving-seeds.json for good: put the number that a failure names there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { world } from './saving-world.mjs';
const kept = JSON.parse(readFileSync(new URL('./saving-seeds.json', import.meta.url), 'utf8')), first = Number(process.env.SAVING_FIRST) || 1 + Math.floor(Math.random() * 1e9), many = Number(process.env.SAVING_RUNS) || 600;
const faults = async (seed, more) => [...(await world({ seed, ...more })).faults].map(([what, how]) => `seed ${seed}: ${what} (${how})`);

test('the runs that failed once', async () => { for (const seed of kept) assert.deepEqual(await faults(seed), []); });
test(`${many} new runs, from ${first}`, async () => { for (let i = 0; i < many; i++) assert.deepEqual(await faults(first + i), []); });
test('this test would notice: the versions before lose work, and it says so', async () => {
  for (const [version, inside, what] of [['4347137', 'claude', 'saved, then gone from the record'], ['4347137', 'helper', 'made, and kept nowhere'], ['714d83d', 'claude', 'saved, then gone from the record'], ['ee819a1', 'browser', 'made, and kept nowhere'], ['ee819a1', 'helper', 'shown, then gone']]) {
    const recordTs = fileURLToPath(new URL(`./fixtures/older-saving/${version}.txt`, import.meta.url)); let seen = false;
    for (let seed = 1; seed <= 60 && !seen; seed++) seen = (await world({ seed, recordTs, inside, newHelper: version !== '4347137' })).faults.has(what);
    assert.ok(seen, `${version}, ${inside}: ${what}`);
  }
});
