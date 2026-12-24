// Chats between an owner and one finder. Every word is locked on the sender's phone.
import { scValToNative } from '@stellar/stellar-sdk';
import { sameBytes, toBytes, toText } from '../bytes.ts';
import { Refused } from '../errors.ts';
import { act, carry } from './act.ts';
import { lockOf, shown } from './keys.ts';
import type { Doing } from './line.ts';
import { ask } from './network.ts';
import { chat, lockTo, noteFor } from './note.ts';
import { chatKeys } from './passkey.ts';
import { openHalf, pad, seal, unpad, unseal } from './seal.ts';
import { idOf, look, nameOf, prove, read } from './sticker.ts';
import live from './testnet.json' with { type: 'json' };
import { bytes, person } from './values.ts';

export type Note = { fromOwner: boolean; at: number; text: string; sending?: boolean };
/** What an owner and one finder said to each other. `open` while they can still write. */
export type Talk = { finder: string; notes: Note[]; open: boolean; paid: bigint; paidAt: number };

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
  const tag = bytes(toBytes(id));
  const [keys, before] = await Promise.all([chatKeys(id), chat(id, claim)]);
  if (before?.finder === me && !sameBytes(before.finder_side.keys.sign, keys.sign.rawPublicKey()))
    await act([live.veetag, 'change_keys', [tag, shown(keys)]]);
  // Written when its turn comes: by then anything sent before it, like the claim itself, is in.
  return carry(live.veetag, 'leave_note', async () => {
    const now = await chat(id, claim);
    if (!now) throw new Refused('leave_note', 7);
    return noteFor(keys, id, now, now.finder !== me, words);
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
