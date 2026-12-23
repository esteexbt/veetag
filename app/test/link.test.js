// A sticker is on somebody's bag for years, so what is written in it can't change.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Keypair } from '@stellar/stellar-sdk';
import { fromHex, sameBytes, toBytes, toHex, toText } from '../src/bytes.ts';
import { same, unwrite, write } from '../src/json.ts';
import { newSecret, secretIn } from '../src/link.ts';

test('a blank sticker has a secret of its own', () => {
  const secrets = Array.from({ length: 100 }, newSecret);
  assert.equal(new Set(secrets).size, 100);
  for (const secret of secrets) {
    assert.equal(secretIn(`https://myveetag.vercel.app/t#${secret}`), secret);
    assert.equal(Keypair.fromRawEd25519Seed(toBytes(secret)).rawPublicKey().length, 32); // It can prove itself to the contract.
  }
});

test('only a Veetag link opens a tag', () => {
  const secret = newSecret();
  for (const text of ['', 'https://example.com', `https://a.b/t#${secret}x`, `https://a.b/x#${secret}`, secret])
    assert.equal(secretIn(text), undefined);
});

test('bytes survive being written down', () => {
  const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
  assert.ok(sameBytes(toBytes(toText(bytes)), bytes));
  assert.ok(sameBytes(fromHex(toHex(bytes)), bytes));
  assert.doesNotMatch(toText(bytes), /[+/=]/); // These would break a link.
  assert.ok(!sameBytes(bytes, bytes.slice(1)));
});

test('money survives being kept on the phone', () => {
  const list = { tags: [{ reward: 123456789012345678n, finder: undefined }], locked: 0 };
  assert.equal(unwrite(write(list)).tags[0].reward, 123456789012345678n);
  assert.ok(same(list, unwrite(write(list))));
  assert.ok(!same(1n, 1));
});
