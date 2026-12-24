// Chats between an owner and one finder. Every word is locked on the sender's phone.
import { scValToNative } from '@stellar/stellar-sdk';
import { sameBytes, toBytes, toText } from '../bytes.ts';
import { Refused } from '../errors.ts';
import { readWord } from '../said.ts';
import { act, carry } from './act.ts';
import { once, saidAt, unpack } from './bundle.ts';
import { lockOf, shown } from './keys.ts';
import { allDone, type Doing } from './line.ts';
import { ask } from './network.ts';
import { type Chat, chat, lockTo, noteFor } from './note.ts';
import { chatKeys } from './passkey.ts';
import { openHalf, pad, seal, unpad, unseal } from './seal.ts';
import { idOf, look, nameOf, prove, read } from './sticker.ts';
import live from './testnet.json' with { type: 'json' };
import { bytes, person } from './values.ts';

/** `state` is only for messages of ours that Stellar may not have yet. */
export type Note = {
  fromOwner: boolean;
  at: number;
  text: string;
  key?: string;
  state?: 'sending' | 'failed';
  isBack?: boolean;
};
/** What an owner and one finder said to each other. `open` while they can still write. `reward` is what is on it now. */
export type Talk = { finder: string; notes: Note[]; open: boolean; paid: bigint; paidAt: number; reward: bigint };
/** Returned without a reward: the owner has said so. */
export const cameBack = ({ notes }: Talk) => notes.some(({ isBack }) => isBack);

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

/** Each chat as it was last read, so a message can go without asking for it again. */
const lately = new Map<string, Chat>();
const readChat = async (id: string, claim: number): Promise<Chat | undefined> => {
  const now = await chat(id, claim);
  if (now) lately.set(`${id} ${claim}`, now);
  return now;
};

/** Send a note. No fingerprint, unless this phone is new to the chat. */
export async function say(id: string, claim: number, me: string, words: string): Promise<Doing> {
  const keys = await chatKeys(id);
  let now = lately.get(`${id} ${claim}`) ?? (await readChat(id, claim));
  if (!now) {
    await allDone(); // The claim itself may still be on its way.
    now = await readChat(id, claim);
  }
  if (!now) throw new Refused('leave_note', 7);
  const { finder, finder_side } = now;
  if (finder === me && !sameBytes(finder_side.keys.sign, keys.sign.rawPublicKey())) {
    await (await act([live.veetag, 'change_keys', [bytes(toBytes(id)), shown(keys)]])).done;
    now = (await readChat(id, claim))!;
  }
  const from = now;
  return carry(live.veetag, 'leave_note', () => noteFor(keys, id, from, finder !== me, words));
}

/** Finished chats never change, so each is read once. Unlocked words stay in memory only. */
const finished = new Map<string, Talk>();

/** A chat, unlocked. Undefined if there isn't one. */
export async function talk(id: string, claim: number, me: string): Promise<Talk | undefined> {
  const slot = `${me} ${id} ${claim}`;
  if (finished.has(slot)) return finished.get(slot);
  const [now, tag, keys] = await Promise.all([readChat(id, claim), read(bytes(toBytes(id))), chatKeys(id)]);
  if (!now) return undefined;
  const lock = await lockTo(keys, id, claim, now, now.finder !== me);
  const opened = await Promise.all(
    now.notes.map(async ({ from_owner: fromOwner, at, body }): Promise<Note[]> => {
      const words = await unseal(lock, body);
      if (words === undefined)
        return [{ fromOwner, at: Number(at), text: "This message can't be read on this phone." }];
      return unpack(unpad(words)).map(({ key, text }) => ({
        fromOwner,
        at: saidAt(key, Number(at)),
        key,
        ...readWord(text, fromOwner),
      }));
    }),
  );
  const notes = once(opened.flat());
  const open = !!tag?.finder && tag.claims === claim && !notes.some(({ isBack }) => isBack);
  const reward = tag?.claims === claim ? tag.reward : 0n;
  const all = { finder: now.finder, notes, open, paid: now.paid, paidAt: Number(now.paid_at), reward };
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
