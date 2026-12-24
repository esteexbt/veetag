// One chat as the contract keeps it, and how a message is written into it. The app and
// our server both use this.
import { nativeToScVal, scValToNative, type xdr } from '@stellar/stellar-sdk';
import { toBytes } from '../bytes.ts';
import { type Keys, lockOf } from './keys.ts';
import { ask } from './network.ts';
import { pad, seal } from './seal.ts';
import live from './testnet.json' with { type: 'json' };
import { bytes, message, person, symbol, whole } from './values.ts';

type Side = { keys: { sign: Uint8Array; seal: Uint8Array }; last: bigint };
export type Chat = {
  claim: number;
  finder: string;
  owner_side: Side;
  finder_side: Side;
  notes: { from_owner: boolean; at: bigint; body: Uint8Array }[];
  paid: bigint;
  paid_at: bigint;
};

export const chat = async (id: string, claim: number): Promise<Chat | undefined> =>
  scValToNative(await ask(live.veetag, 'chat', [bytes(toBytes(id)), whole(claim, 'u32')])) ?? undefined;

/** The key to one chat, for whichever side this phone is on. */
export const lockTo = (keys: Keys, id: string, claim: number, { owner_side, finder_side }: Chat, amOwner: boolean) =>
  lockOf(keys, id, claim, { owner: owner_side.keys.seal, finder: finder_side.keys.seal }, amOwner);

/** What `leave_note` asks for: the words, locked, and the writer's signature on them. */
export async function noteFor(
  keys: Keys,
  id: string,
  now: Chat,
  fromOwner: boolean,
  words: string,
): Promise<xdr.ScVal[]> {
  const tag = bytes(toBytes(id));
  const { last } = fromOwner ? now.owner_side : now.finder_side;
  const body = bytes(await seal(await lockTo(keys, id, now.claim, now, fromOwner), pad(words)));
  const written = BigInt(Date.now());
  const number = whole(written > last ? written : last + 1n, 'u64');
  const about = message(symbol('note'), person(live.veetag), tag, whole(now.claim, 'u32'), number, body);
  return [tag, nativeToScVal(fromOwner), number, body, bytes(keys.sign.sign(about))];
}
