import assert from 'node:assert/strict';
import { peekRows, roomFor } from '../app/src/stick-layout.ts';

const text = Array.from({length: 13}, (_, i) => ({x1: 18, x2: 222, y: 20 + 24 * i}));
assert.deepEqual(roomFor(380, 318, text, 140, 98), {left: 240, top: 0, width: 140, height: 318});
assert.equal(roomFor(380, 318, text, 260, 98), undefined);
assert.equal(roomFor(160, 318, text, 140, 98), undefined);
const crossing = [...text, {x1: 230, x2: 375, y: 148}];
const room = roomFor(380, 318, crossing, 140, 98);
assert.equal(room.top, 168);
assert.equal(room.height, 150);
assert.deepEqual(roomFor(380, 318, [], 260, 98), {left: 0, top: 0, width: 380, height: 318});
const rows = Array.from({length: 5}, (_, i) => ({left: 18, right: 222, top: 28 + i * 34, bottom: 44 + i * 34}));
assert.deepEqual(peekRows(rows, 255, 242), rows);
assert.equal(peekRows(rows.slice(1), 255, 242), undefined, 'all four beats need their lines');
assert.equal(peekRows(rows, 232, 242), undefined, 'the side peek needs a right margin');
assert.equal(peekRows(rows, 255, 220), undefined, 'the inverted pose needs space below the last line');
console.log('PASS room selection for crowded, narrow, interrupted and empty chats');
