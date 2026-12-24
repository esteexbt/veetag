// Tags: making them, reading them, and everything an owner does with a reward.
import { scValToNative } from '@stellar/stellar-sdk';
import { toText } from '../bytes.ts';
import { CODE_BYTES } from '../picture/code.ts';
import { act } from './act.ts';
import { cameBack, talk } from './chats.ts';
import { shown } from './keys.ts';
import type { Doing } from './line.ts';
import { ask } from './network.ts';
import { chatKeys, namesSecret } from './passkey.ts';
import { keyFrom, seal, secretOf, unseal } from './seal.ts';
import { idOf, nameOf, prove, read, type State } from './sticker.ts';
import live from './testnet.json' with { type: 'json' };
import { bytes, person, units } from './values.ts';

export type Item = { name: string; kind: string };
/** What the label holds. `code` is what a picture hides. Blank stickers and the first tags have none. */
type Label = Item & { secret: string; code?: string };
/** `isBack`: returned without a reward. Stellar names the finder until they finish, or for three days. */
export type Mine = State & Label & { id: string; isBack?: boolean };

/** The secret behind a code read from a picture. */
export const secretFrom = async (code: Uint8Array) => toText(await secretOf(code));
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
      const { label, ownerSeal, ownerSign, ...state } = tag;
      const mine = { ...state, ...(JSON.parse(inside) as Label), id: toText(id) };
      return { ...mine, isBack: await cameHome(mine) };
    }),
  );
  const tags = all.filter((tag) => tag !== undefined).reverse();
  return { tags, locked: ids.length - tags.length };
}

async function cameHome({ id, claims, owner, finder }: Mine): Promise<boolean> {
  if (!finder) return false;
  const chat = await talk(id, claims, owner);
  return !!chat && cameBack(chat);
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
