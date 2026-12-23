// Passkeys sign in one shape and Stellar reads another. Getting this wrong locks people out.
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign, verify } from 'node:crypto';
import test from 'node:test';
import { bare } from '../src/chain/passkey.ts';

const HALF = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n / 2n;

test('a passkey signature becomes the two bare numbers Stellar checks', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  for (let i = 0; i < 200; i++) {
    const words = createHash('sha256').update(`${i}`).digest();
    const made = bare(new Uint8Array(sign('sha256', words, privateKey)));
    assert.equal(made.length, 64); // However short either number came out.
    assert.ok(BigInt(`0x${Buffer.from(made.slice(32)).toString('hex')}`) <= HALF);
    assert.ok(verify('sha256', words, { key: publicKey, dsaEncoding: 'ieee-p1363' }, made));
  }
});
