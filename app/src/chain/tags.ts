// Everything the app does with a tag, on top of the Veetag contract.
import { Keypair, nativeToScVal, scValToNative, type xdr } from '@stellar/stellar-sdk';
import { keyFrom, seal, unseal } from './seal';
import live from './testnet.json';
import { act, type Doing, ask, namesSecret, person } from './wallet';

export const UNIT = 10_000_000n;
export type Item = { name: string; kind: string };
export type State = {
  owner: string;
  label: Uint8Array;
  reward: bigint;
  finder?: string;
  claimEnds: number;
  closing: boolean;
  returns: number;
};
export type Mine = State & Item & { secret: string };
export type Note = { fromOwner: boolean; at: number; text: string };

const bytes = (value: Uint8Array): xdr.ScVal => nativeToScVal(value, { type: 'bytes' });
const units = (value: bigint): xdr.ScVal => nativeToScVal(value, { type: 'i128' });
const toText = (value: Uint8Array) =>
  btoa(String.fromCharCode(...value)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const toBytes = (value: string) =>
  Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0));

/** The secret travels after the #, so it never reaches a web server. */
export const linkFor = (secret: string) => `${location.origin}/t#${secret}`;
const keyOf = (secret: string) => Keypair.fromRawEd25519Seed(toBytes(secret));
const idOf = (secret: string) => bytes(keyOf(secret).rawPublicKey());

function prove(secret: string, action: string, who: string) {
  const message = nativeToScVal([
    nativeToScVal(action, { type: 'symbol' }),
    person(live.veetag),
    person(who),
  ]).toXdr();
  return bytes(keyOf(secret).sign(message));
}

async function read(id: xdr.ScVal): Promise<State | undefined> {
  const tag = scValToNative(await ask(live.veetag, 'get', [id]));
  if (!tag) return undefined;
  return {
    owner: tag.owner,
    label: tag.label,
    reward: tag.reward,
    finder: tag.finder ?? undefined,
    claimEnds: Number(tag.claim_ends),
    closing: tag.closing,
    returns: tag.returns,
  };
}

export const look = (secret: string) => read(idOf(secret));

/** Make a tag for something. Free. */
export async function makeTag(owner: string, item: Item): Promise<Doing & { tag: Mine }> {
  const secret = toText(crypto.getRandomValues(new Uint8Array(32)));
  const names = await keyFrom((await namesSecret(true))!, 'names');
  const label = await seal(names, JSON.stringify({ ...item, secret }));
  const doing = await act(live.veetag, 'register', [person(owner), idOf(secret), bytes(label), prove(secret, 'register', owner)]);
  return { ...doing, tag: { ...item, secret, owner, label, reward: 0n, claimEnds: 0, closing: false, returns: 0 } };
}

/**
 * Every tag this person has made, with its name unlocked. `locked` counts the
 * ones made on another device whose passkey couldn't share its secret.
 */
export async function myTags(owner: string): Promise<{ tags: Mine[]; locked: number }> {
  const ids: Uint8Array[] = scValToNative(await ask(live.veetag, 'tags_of', [person(owner)]));
  if (!ids.length) return { tags: [], locked: 0 };
  const secret = await namesSecret(false);
  const names = secret && (await keyFrom(secret, 'names'));
  const all = await Promise.all(
    ids.map(async (id) => {
      const state = await read(bytes(id));
      const label = state && names && (await unseal(names, state.label));
      return state && label ? { ...state, ...(JSON.parse(label) as Item & { secret: string }) } : undefined;
    }),
  );
  const tags = all.filter((tag) => tag !== undefined).reverse();
  return { tags, locked: ids.length - tags.length };
}

/** Lock a reward. The signature covers exactly this amount, going only to Veetag's contract. */
export const addReward = (owner: string, secret: string, amount: bigint) =>
  act(live.veetag, 'add_reward', [idOf(secret), units(amount)], [
    [live.token, 'transfer', [person(owner), person(live.veetag), units(amount)]],
  ]);

const notesKey = (secret: string) => keyFrom(toBytes(secret), 'messages');

/** Say you have it. The first message goes along in the same step. */
export async function found(secret: string, finder: string, message: string): Promise<Doing> {
  const note = message ? await seal(await notesKey(secret), message) : new Uint8Array();
  return act(live.veetag, 'found', [idOf(secret), person(finder), bytes(note), prove(secret, 'found', finder)]);
}

export async function say(secret: string, author: string, message: string): Promise<Doing> {
  return act(live.veetag, 'leave_note', [idOf(secret), person(author), bytes(await seal(await notesKey(secret), message))]);
}

export async function messages(secret: string): Promise<Note[]> {
  const key = await notesKey(secret);
  const notes: { from_owner: boolean; at: bigint; body: Uint8Array }[] = scValToNative(
    await ask(live.veetag, 'notes', [idOf(secret)]),
  );
  return Promise.all(
    notes.map(async (note) => ({
      fromOwner: note.from_owner,
      at: Number(note.at),
      text: (await unseal(key, note.body)) ?? '',
    })),
  );
}

export const pay = (secret: string, finder: string) => act(live.veetag, 'pay', [idOf(secret), person(finder)]);
/** Asks for the reward back. If a finder is on the way, it waits for them first. */
export const takeBack = (secret: string) => act(live.veetag, 'take_back', [idOf(secret)]);
export const dropClaim = (secret: string) => act(live.veetag, 'drop_claim', [idOf(secret)]);
export const retire = (secret: string) => act(live.veetag, 'retire', [idOf(secret)]);

export async function balance(who: string): Promise<bigint> {
  return scValToNative(await ask(live.token, 'balance', [person(who)]));
}
/** Free test dollars, once a day. */
export const collect = (who: string) => act(live.testDollars, 'collect', [person(who)]);
export const sendMoney = (from: string, to: string, amount: bigint) =>
  act(live.token, 'transfer', [person(from), person(to), units(amount)]);
