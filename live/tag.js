// A tag is a key pair. The public key is its name on Stellar. The secret is
// inside the printed QR code, and signing with it shows you have seen the sticker.
import { Address, Keypair, nativeToScVal } from '@stellar/stellar-sdk';

export const newTag = () => Keypair.random();

/** The bytes the contract checks: (action, contract, person). */
export function proofMessage(action, contract, person) {
  const value = nativeToScVal([action, new Address(contract), new Address(person)], {
    type: ['symbol', 'address', 'address'],
  });
  return value.toXdr();
}

export const prove = (tag, action, contract, person) =>
  tag.sign(proofMessage(action, contract, person));

/** A note's signature, by the chat key of whoever wrote it. */
export function signNote(chat, contract, tag, claim, number, body) {
  const value = nativeToScVal(['note', new Address(contract), tag, claim, number, body], {
    type: ['symbol', 'address', 'bytes', 'u32', 'u64', 'bytes'],
  });
  return chat.sign(value.toXdr());
}
