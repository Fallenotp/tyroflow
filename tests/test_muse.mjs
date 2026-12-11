import assert from 'node:assert/strict';
import { muses, variantFor } from '../app/src/muses.ts';
assert.equal(Object.keys(muses).length, 11);
for (const key of ['cat','cloud','diamond','bulb','bubble']) assert.equal(key in muses,false);
assert.equal(variantFor(1,0),0);
for (const size of [3,5]) for (let i=0; i<size; i++) {
  const next=variantFor(size,i);
  assert(next!==i && next>=0 && next<size);
}
console.log('PASS 11 selected muses and no immediate variant repeats');
