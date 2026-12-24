// One bell: a list of phones to ring, locked, on Stellar. The app and our server both use this.
import { type Keypair, nativeToScVal, scValToNative, type xdr } from '@stellar/stellar-sdk';
import type { Device } from '../ring/lock.ts';
import { ask } from './network.ts';
import { seal, unseal } from './seal.ts';
import live from './testnet.json' with { type: 'json' };
import { bytes, message, person, symbol, whole } from './values.ts';

/** `gone` is an old address to take off. `again` hangs the bell even if nothing changed, as bells only last 60 days. */
export type Change = { device?: Device; gone?: string; again?: boolean };

const ROOM = 1900; // How many letters fit on one bell.

export async function devicesOn(bell: Uint8Array, lock: CryptoKey): Promise<Device[]> {
  const written: Uint8Array = scValToNative(await ask(live.doorbell, 'read', [bytes(bell)]));
  const list = written.length ? await unseal(lock, written) : undefined;
  return list ? JSON.parse(list) : [];
}

/** What has to be written on a bell, or nothing if it already says the right thing. */
export async function noticeFor(
  key: Keypair,
  lock: CryptoKey,
  { device, gone, again }: Change,
): Promise<xdr.ScVal | undefined> {
  const bell = key.rawPublicKey();
  const before = await devicesOn(bell, lock);
  const others = before.filter(({ url }) => url !== device?.url && url !== gone);
  const after = device ? [device, ...others] : others;
  while (JSON.stringify(after).length > ROOM) after.pop(); // The newest few phones.
  if (!again && JSON.stringify(after) === JSON.stringify(before)) return undefined;
  const address = bytes(after.length ? await seal(lock, JSON.stringify(after)) : new Uint8Array());
  const number = whole(BigInt(Date.now()), 'u64');
  const proof = key.sign(message(symbol('bell'), person(live.doorbell), bytes(bell), number, address));
  return nativeToScVal(
    { address, bell: bytes(bell), number, proof: bytes(proof) },
    { type: { address: ['symbol'], bell: ['symbol'], number: ['symbol'], proof: ['symbol'] } },
  );
}
