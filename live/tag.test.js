import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Keypair } from '@stellar/stellar-sdk';
import { newTag, prove, signNote } from './tag.js';

const contract = 'CAAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQC526';
const account = 'GABAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEJXA';
const passkeyWallet = 'CABQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGCK3';
const tag = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(7));
const hex = (bytes) => Buffer.from(bytes).toString('hex');

// The contract's own test checks this same signature.
test('signs exactly what the contract checks', () => {
  assert.equal(
    hex(prove(tag, 'found', contract, account)),
    '945ef21c60c8440a6eaf6c6d075434abe87f74c7d5b5be9d0fea688cf63b1896' +
      '07ccab85388e3b24f9be179b09bed071e8c618676635ac8b37c32ed0165ef005',
  );
});

test('signs a note exactly the way the contract checks it', () => {
  const chat = Keypair.fromRawEd25519Seed(new Uint8Array(32).fill(22));
  const body = new TextEncoder().encode('sealed');
  assert.equal(
    hex(signNote(chat, contract, tag.rawPublicKey(), 3, 1_766_500_000_000n, body)),
    'b9fecb04dd016b4f5dc8c3a42142a90d156fa1819f95457984090708a2716985' +
      'd7d9c6770544decacc1c27f71a33e57a2f9e424783b9a7dc42af1567d96c7601',
  );
});

test('a proof changes with the person and the action', () => {
  const proofs = [
    prove(tag, 'found', contract, account),
    prove(tag, 'found', contract, passkeyWallet),
    prove(tag, 'register', contract, account),
  ].map(hex);
  assert.equal(new Set(proofs).size, 3);
});

test('every tag is different', () => {
  assert.notEqual(newTag().publicKey(), newTag().publicKey());
});
