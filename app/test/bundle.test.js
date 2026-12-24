// Several messages can share one note, and the same one can arrive twice. Everyone must
// still see each message once, whole and in order.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fits, once, pack, saidAt, thatFit, unpack } from '../src/chain/bundle.ts';

const word = (key, text) => ({ key: String(key), text });

test('messages come out of a note as they went in', () => {
  const words = [word(1, 'hello'), word(2, 'by the gate\n6pm 🌉'), word(3, '')];
  assert.deepEqual(unpack(pack(words)), words);
});

test('a note from before still reads', () => {
  assert.deepEqual(unpack('At the shop'), [{ key: '', text: 'At the shop' }]);
});

test('the oldest messages go first when they do not all fit', () => {
  const words = [1, 2, 3, 4].map((n) => word(n, 'x'.repeat(200)));
  const first = thatFit(words);
  assert.deepEqual(first, words.slice(0, 2));
  assert.ok(fits(first) && !fits(words));
});

test('a message sent twice shows once, and old ones without a name all show', () => {
  const note = (key, fromOwner = true) => ({ key, fromOwner });
  const notes = [note('1'), note('1'), note('1', false), note(''), note('')];
  assert.equal(once(notes).length, 4);
});

test("a wrong clock on the writer's phone is not believed", () => {
  assert.equal(saidAt('1000000', 1004), 1000);
  assert.equal(saidAt('1000000', 99999), 99999);
  assert.equal(saidAt('', 1004), 1004);
});
