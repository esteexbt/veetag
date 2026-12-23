// Tags: making them, reading them, and everything an owner does with a reward.
import { Keypair, scValToNative, type xdr } from '@stellar/stellar-sdk';
import { toBytes, toText } from '../bytes.ts';
import { CODE_BYTES } from '../picture/code.ts';
import { act } from './act.ts';
import { chatKeys, shown } from './keys.ts';
import type { Doing } from './line.ts';
import { ask } from './network.ts';
import { namesSecret } from './passkey.ts';
import { keyFrom, seal, secretOf, unseal } from './seal.ts';
import live from './testnet.json' with { type: 'json' };
import { bytes, message, person, symbol, units } from './values.ts';

export type Item = { name: string; kind: string };
export type State = {
  owner: string;
  reward: bigint;
  finder?: string;
  claimEnds: number;
  closing: boolean;
  returns: number;
  claims: number;
};
/** The locked parts, which pages have no use for. `ownerSeal` is the owner's half of the key for every chat. */
type Locked = { label: Uint8Array; ownerSeal: Uint8Array };
/** What the label holds. `code` is what a picture hides. Blank stickers and the first tags have none. */
type Label = Item & { secret: string; code?: string };
export type Mine = State & Label & { id: string };

const keyOf = (secret: string) => Keypair.fromRawEd25519Seed(toBytes(secret));
/** The secret behind a code read from a picture. */
export const secretFrom = async (code: Uint8Array) => toText(await secretOf(code));
/** A tag's name on Stellar. Anyone may see it, and it opens nothing. */
export const nameOf = (secret: string) => toText(keyOf(secret).rawPublicKey());
export const idOf = (secret: string) => bytes(keyOf(secret).rawPublicKey());

/** Shows that whoever is doing this has the tag itself in front of them. */
export const prove = (secret: string, action: string, who: string) =>
  bytes(keyOf(secret).sign(message(symbol(action), person(live.veetag), person(who))));

export async function read(id: xdr.ScVal): Promise<(State & Locked) | undefined> {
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
    claims: tag.claims,
    ownerSeal: tag.keys.seal,
  };
}

export const look = (secret: string) => read(idOf(secret));

/**
 * Make a tag for something. Free. A blank sticker brings its own secret. Any other tag
 * gets a new one, made from a code short enough to hide in a picture.
 */
export async function makeTag(owner: string, item: Item, blank?: string): Promise<Doing & { tag: Mine }> {
  const short = blank ? undefined : crypto.getRandomValues(new Uint8Array(CODE_BYTES));
  const secret = blank ?? (await secretFrom(short!));
  const inside: Label = { ...item, secret, code: short && toText(short) };
  const id = nameOf(secret);
  const names = await keyFrom((await namesSecret(true))!, 'names');
  const label = await seal(names, JSON.stringify(inside));
  const doing = await act([
    live.veetag,
    'register',
    [person(owner), idOf(secret), bytes(label), shown(await chatKeys(id)), prove(secret, 'register', owner)],
  ]);
  const fresh: State = { owner, reward: 0n, claimEnds: 0, closing: false, returns: 0, claims: 0 };
  return { ...doing, tag: { ...fresh, ...inside, id } };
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
    ids.map(async (id): Promise<Mine | undefined> => {
      const tag = await read(bytes(id));
      const inside = tag && names && (await unseal(names, tag.label));
      if (!inside) return undefined;
      const { label, ownerSeal, ...state } = tag;
      return { ...state, ...(JSON.parse(inside) as Label), id: toText(id) };
    }),
  );
  const tags = all.filter((tag) => tag !== undefined).reverse();
  return { tags, locked: ids.length - tags.length };
}

/** Lock a reward. The signature covers exactly this amount, going only to Veetag's contract. */
export const addReward = (owner: string, secret: string, amount: bigint) =>
  act(
    [live.veetag, 'add_reward', [idOf(secret), units(amount)]],
    [[live.token, 'transfer', [person(owner), person(live.veetag), units(amount)]]],
  );

export const pay = (secret: string, finder: string) => act([live.veetag, 'pay', [idOf(secret), person(finder)]]);
/** Asks for the reward back. If a finder is on the way, it waits for them first. */
export const takeBack = (secret: string) => act([live.veetag, 'take_back', [idOf(secret)]]);
export const retire = (secret: string) => act([live.veetag, 'retire', [idOf(secret)]]);
