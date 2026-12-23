// The keys a person writes with in one tag's chats: one signs, the other locks.
import { Keypair, nativeToScVal } from '@stellar/stellar-sdk';
import { toText } from '../bytes.ts';
import { chatSecret } from './passkey.ts';
import { bytesFrom, chatLock, openHalf } from './seal.ts';
import live from './testnet.json' with { type: 'json' };

export type Keys = { sign: Keypair; seal: Uint8Array };
/** The halves of the locking keys that everyone may see. */
type Halves = { owner: Uint8Array; finder: Uint8Array };

export async function chatKeys(id: string): Promise<Keys> {
  const secret = await chatSecret(id);
  return { sign: Keypair.fromRawEd25519Seed(await bytesFrom(secret, 'sign')), seal: await bytesFrom(secret, 'seal') };
}

/** The halves that go on Stellar. */
export const shown = ({ sign, seal }: Keys) =>
  nativeToScVal(
    { seal: openHalf(seal), sign: sign.rawPublicKey() },
    { type: { seal: ['symbol', 'bytes'], sign: ['symbol', 'bytes'] } },
  );

/** The key both phones arrive at for this one chat. */
export const lockOf = (keys: Keys, id: string, claim: number, { owner, finder }: Halves, amOwner: boolean) =>
  chatLock(keys.seal, amOwner ? finder : owner, [live.veetag, id, claim, toText(owner), toText(finder)].join(' '));
