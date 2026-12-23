// The promises about private chats: only the two people in one can read it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chatLock, openHalf, pad, seal, unpad, unseal } from '../src/chain/seal.ts';

const someone = () => crypto.getRandomValues(new Uint8Array(32));
const [owner, finder] = [someone(), someone()];
const about = 'contract tag 1';
const words = "I'm at the shop by the bridge until 6.";

test('both phones can read what either one writes', async () => {
  const ownerLock = await chatLock(owner, openHalf(finder), about);
  const finderLock = await chatLock(finder, openHalf(owner), about);
  assert.equal(unpad(await unseal(ownerLock, await seal(finderLock, pad(words)))), words);
  assert.equal(unpad(await unseal(finderLock, await seal(ownerLock, pad(words)))), words);
});

test('nobody else can, even knowing everything that is public', async () => {
  const sealed = await seal(await chatLock(owner, openHalf(finder), about), pad(words));
  const stranger = someone();
  for (const theirs of [openHalf(owner), openHalf(finder)])
    assert.equal(await unseal(await chatLock(stranger, theirs, about), sealed), undefined);
});

test('one chat does not open another between the same two people', async () => {
  const sealed = await seal(await chatLock(owner, openHalf(finder), about), pad(words));
  assert.equal(await unseal(await chatLock(owner, openHalf(finder), 'contract tag 2'), sealed), undefined);
});

test('a changed message does not open', async () => {
  const lock = await chatLock(owner, openHalf(finder), about);
  const sealed = await seal(lock, pad(words));
  sealed[20] ^= 1;
  assert.equal(await unseal(lock, sealed), undefined);
});

test('the same words never look the same twice, and short ones look alike in size', async () => {
  const lock = await chatLock(owner, openHalf(finder), about);
  const [a, b, long] = await Promise.all([seal(lock, pad('Yes')), seal(lock, pad('Yes')), seal(lock, pad(words))]);
  assert.notDeepEqual(a, b);
  assert.equal(a.length, long.length);
});
