// Chats between an owner and one finder. Every word is locked on the sender's phone.
import { nativeToScVal, scValToNative } from '@stellar/stellar-sdk';
import { sameBytes, toBytes, toText } from '../bytes.ts';
import { Refused } from '../errors.ts';
import { act, carry } from './act.ts';
import { chatKeys, type Keys, lockOf, shown } from './keys.ts';
import type { Doing } from './line.ts';
import { ask } from './network.ts';
import { openHalf, pad, seal, unpad, unseal } from './seal.ts';
import { idOf, look, nameOf, prove, read } from './tags.ts';
import live from './testnet.json' with { type: 'json' };
import { bytes, message, person, symbol, whole } from './values.ts';

export type Note = { fromOwner: boolean; at: number; text: string; sending?: boolean };
/** What an owner and one finder said to each other. `open` while they can still write. */
export type Talk = { finder: string; notes: Note[]; open: boolean; paid: bigint; paidAt: number };

/** A chat as the contract keeps it. */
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

/** Say you have it. The first message goes along in the same step. */
export async function found(secret: string, finder: string, words: string): Promise<Doing> {
  const id = nameOf(secret);
  const [keys, tag] = await Promise.all([chatKeys(id), look(secret)]);
  if (!tag) throw new Refused('found', 2);
  const halves = { owner: tag.ownerSeal, finder: openHalf(keys.seal) };
  const lock = await lockOf(keys, id, tag.claims + 1, halves, false);
  const note = words ? await seal(lock, pad(words)) : new Uint8Array();
  return act([
    live.veetag,
    'found',
    [idOf(secret), person(finder), shown(keys), bytes(note), prove(secret, 'found', finder)],
  ]);
}

export const dropClaim = (secret: string) => act([live.veetag, 'drop_claim', [idOf(secret)]]);

/** Send a message. No fingerprint, unless this phone is new to the chat. */
export async function say(id: string, claim: number, me: string, words: string): Promise<Doing> {
  const written = BigInt(Date.now());
  const tag = bytes(toBytes(id));
  const [keys, before] = await Promise.all([chatKeys(id), chat(id, claim)]);
  if (before?.finder === me && !sameBytes(before.finder_side.keys.sign, keys.sign.rawPublicKey()))
    await act([live.veetag, 'change_keys', [tag, shown(keys)]]);
  // Written when its turn comes: by then anything sent before it, like the claim itself, is in.
  return carry(live.veetag, 'leave_note', async () => {
    const now = await chat(id, claim);
    if (!now) throw new Refused('leave_note', 7);
    const fromOwner = now.finder !== me;
    const { last } = fromOwner ? now.owner_side : now.finder_side;
    const body = bytes(await seal(await lockTo(keys, id, claim, now, fromOwner), pad(words)));
    const number = whole(written > last ? written : last + 1n, 'u64');
    const signed = keys.sign.sign(message(symbol('note'), person(live.veetag), tag, whole(claim, 'u32'), number, body));
    return [tag, nativeToScVal(fromOwner), number, body, bytes(signed)];
  });
}

/** Finished chats never change, so each is read once. Unlocked words stay in memory only. */
const finished = new Map<string, Talk>();

/** A chat, unlocked. Undefined if there isn't one. */
export async function talk(id: string, claim: number, me: string): Promise<Talk | undefined> {
  const slot = `${me} ${id} ${claim}`;
  if (finished.has(slot)) return finished.get(slot);
  const [now, tag, keys] = await Promise.all([chat(id, claim), read(bytes(toBytes(id))), chatKeys(id)]);
  if (!now) return undefined;
  const lock = await lockTo(keys, id, claim, now, now.finder !== me);
  const notes = await Promise.all(
    now.notes.map(async ({ from_owner: fromOwner, at, body }) => {
      const words = await unseal(lock, body);
      const text = words === undefined ? "This message can't be read on this phone." : unpad(words);
      return { fromOwner, at: Number(at), text };
    }),
  );
  const open = !!tag?.finder && tag.claims === claim;
  const all = { finder: now.finder, notes, open, paid: now.paid, paidAt: Number(now.paid_at) };
  // The chat and the tag are read at the same moment, and a payment can land in between.
  // So an unpaid chat is only over for good once someone else has found the same thing.
  if (now.paid || (tag && tag.claims > claim)) finished.set(slot, all);
  return all;
}

export type Find = { id: string; claim: number };
/** Everything this person has said they found, newest first. */
export async function myFinds(me: string): Promise<Find[]> {
  const finds: { tag: Uint8Array; claim: number }[] = scValToNative(await ask(live.veetag, 'finds_of', [person(me)]));
  return finds.map(({ tag, claim }) => ({ id: toText(tag), claim })).reverse();
}
