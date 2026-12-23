// Everything the app does with a tag, on top of the Veetag contract.
import { Keypair, nativeToScVal, scValToNative, type xdr } from '@stellar/stellar-sdk';
import { CODE_BYTES } from '../picture/hidden';
import { bytesFrom, chatLock, keyFrom, openHalf, pad, seal, secretOf, unpad, unseal } from './seal';
import { type Device, lockFor as lockNews } from '../ring/lock';
import live from './testnet.json';
import { act, type Doing, ask, carry, chatSecret, namesSecret, person } from './wallet';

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
  claims: number;
};
/** `code` is what a picture hides. Tags from before pictures have none. */
export type Mine = State & Item & { secret: string; code?: string; id: string };
export type Note = { fromOwner: boolean; at: number; text: string; sending?: boolean };
/** What an owner and one finder said to each other. `open` while they can still write. */
export type Talk = { finder: string; notes: Note[]; open: boolean; paid: bigint; paidAt: number };

const bytes = (value: Uint8Array): xdr.ScVal => nativeToScVal(value, { type: 'bytes' });
const whole = (value: bigint | number, type: 'u32' | 'u64'): xdr.ScVal => nativeToScVal(value, { type });
const units = (value: bigint): xdr.ScVal => nativeToScVal(value, { type: 'i128' });
const toText = (value: Uint8Array) =>
  btoa(String.fromCharCode(...value)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
export const toBytes = (value: string) =>
  Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0));

/** The secret travels after the #, so it never reaches a web server. */
export const linkFor = (secret: string) => `${location.origin}/t#${secret}`;
const keyOf = (secret: string) => Keypair.fromRawEd25519Seed(toBytes(secret));
/** The secret behind a code read from a picture. */
export const secretFrom = async (code: Uint8Array) => toText(await secretOf(code));
/** A tag's name on Stellar. Anyone may see it, and it opens nothing. */
export const nameOf = (secret: string) => toText(keyOf(secret).rawPublicKey());
const idOf = (secret: string) => bytes(toBytes(nameOf(secret)));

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
    claims: tag.claims,
  };
}

export const look = (secret: string) => read(idOf(secret));

/** Make a tag for something. Free. */
export async function makeTag(owner: string, item: Item): Promise<Doing & { tag: Mine }> {
  const short = crypto.getRandomValues(new Uint8Array(CODE_BYTES));
  const secret = await secretFrom(short);
  const code = toText(short);
  const names = await keyFrom((await namesSecret(true))!, 'names');
  const label = await seal(names, JSON.stringify({ ...item, secret, code }));
  const doing = await act(live.veetag, 'register', [person(owner), idOf(secret), bytes(label), shown(await chatKeys(nameOf(secret))), prove(secret, 'register', owner)]);
  return { ...doing, tag: { ...item, secret, code, id: nameOf(secret), owner, label, reward: 0n, claimEnds: 0, closing: false, returns: 0, claims: 0 } };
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
      return state && label ? { ...state, id: toText(id), ...(JSON.parse(label) as Item & { secret: string; code?: string }) } : undefined;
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

type Keys = { sign: Keypair; seal: Uint8Array };
type Chat = {
  claim: number;
  finder: string;
  owner_side: Side;
  finder_side: Side;
  notes: { from_owner: boolean; at: bigint; body: Uint8Array }[];
  paid: bigint;
  paid_at: bigint;
};
type Side = { keys: { sign: Uint8Array; seal: Uint8Array }; last: bigint };

/** What this person writes in one tag's chats with: one key signs, the other locks. */
async function chatKeys(id: string): Promise<Keys> {
  const secret = await chatSecret(id);
  return { sign: Keypair.fromRawEd25519Seed(await bytesFrom(secret, 'sign')), seal: await bytesFrom(secret, 'seal') };
}
/** The halves that go on Stellar. */
const shown = ({ sign, seal: secret }: Keys) =>
  nativeToScVal({ seal: openHalf(secret), sign: sign.rawPublicKey() }, { type: { seal: ['symbol', 'bytes'], sign: ['symbol', 'bytes'] } });

/** The key both phones arrive at for this one chat. */
const lockFor = (keys: Keys, id: string, claim: number, owner: Uint8Array, finder: Uint8Array, fromOwner: boolean) =>
  chatLock(keys.seal, fromOwner ? finder : owner, [live.veetag, id, claim, toText(owner), toText(finder)].join(' '));

const chat = async (id: string, claim: number): Promise<Chat | undefined> =>
  scValToNative(await ask(live.veetag, 'chat', [bytes(toBytes(id)), whole(claim, 'u32')])) ?? undefined;

/** Say you have it. The first message goes along in the same step. */
export async function found(secret: string, finder: string, message: string): Promise<Doing> {
  const id = nameOf(secret);
  const [keys, tag] = await Promise.all([chatKeys(id), ask(live.veetag, 'get', [idOf(secret)]).then(scValToNative)]);
  if (!tag) throw new Error('Contract, #2');
  const lock = await lockFor(keys, id, tag.claims + 1, tag.keys.seal, openHalf(keys.seal), false);
  const note = message ? await seal(lock, pad(message)) : new Uint8Array();
  return act(live.veetag, 'found', [idOf(secret), person(finder), shown(keys), bytes(note), prove(secret, 'found', finder)]);
}

/** Send a message. No fingerprint, unless this phone is new to the chat. */
export async function say(id: string, claim: number, me: string, message: string): Promise<Doing> {
  const written = BigInt(Date.now());
  const [keys, before] = await Promise.all([chatKeys(id), chat(id, claim)]);
  if (before?.finder === me && toText(before.finder_side.keys.sign) !== toText(keys.sign.rawPublicKey()))
    await act(live.veetag, 'change_keys', [bytes(toBytes(id)), shown(keys)]);
  // Written when its turn comes: by then anything sent before it, like the claim itself, is in.
  return carry(async () => {
    const now = await chat(id, claim);
    if (!now) throw new Error('Contract, #7');
    const fromOwner = now.finder !== me;
    const { last } = fromOwner ? now.owner_side : now.finder_side;
    const lock = await lockFor(keys, id, claim, now.owner_side.keys.seal, now.finder_side.keys.seal, fromOwner);
    const body = bytes(await seal(lock, pad(message)));
    const number = whole(written > last ? written : last + 1n, 'u64');
    const tag = bytes(toBytes(id));
    const note = nativeToScVal([nativeToScVal('note', { type: 'symbol' }), person(live.veetag), tag, whole(claim, 'u32'), number, body]);
    return [live.veetag, 'leave_note', [tag, nativeToScVal(fromOwner), number, body, bytes(keys.sign.sign(note.toXdr()))]];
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
  const lock = await lockFor(keys, id, claim, now.owner_side.keys.seal, now.finder_side.keys.seal, now.finder !== me);
  const notes = await Promise.all(
    now.notes.map(async (note) => {
      const text = await unseal(lock, note.body);
      return { fromOwner: note.from_owner, at: Number(note.at), text: text === undefined ? "This message can't be read on this phone." : unpad(text) };
    }),
  );
  const open = !!tag?.finder && tag.claims === claim;
  const all = { finder: now.finder, notes, open, paid: now.paid, paidAt: Number(now.paid_at) };
  if (!open) finished.set(slot, all);
  return all;
}

/** Everything this person has said they found, newest first. */
export async function myFinds(me: string): Promise<{ id: string; claim: number }[]> {
  const finds: { tag: Uint8Array; claim: number }[] = scValToNative(await ask(live.veetag, 'finds_of', [person(me)]));
  return finds.map(({ tag, claim }) => ({ id: toText(tag), claim })).reverse();
}

// Notifications. Each side of a chat hangs a bell on Stellar with its phone's address
// on it. The owner's can be read by whoever holds the sticker, the finder's only by
// the owner. Hanging one needs no fingerprint: the chat key signs it.
type Where = { secret: string } | { id: string; claim: number };
const bellKey = (secret: string) => keyFrom(toBytes(secret), 'bell');

/** Who a bell belongs to on this phone, and what locks it. */
async function myBell(where: Where): Promise<{ keys: Keys; lock: CryptoKey } | undefined> {
  if ('secret' in where) return { keys: await chatKeys(nameOf(where.secret)), lock: await bellKey(where.secret) };
  const [keys, now] = await Promise.all([chatKeys(where.id), chat(where.id, where.claim)]);
  return now && { keys, lock: await lockFor(keys, where.id, where.claim, now.owner_side.keys.seal, now.finder_side.keys.seal, false) };
}
async function devicesOn(bell: Uint8Array, lock: CryptoKey): Promise<Device[]> {
  const written: Uint8Array = scValToNative(await ask(live.doorbell, 'read', [bytes(bell)]));
  const list = written.length ? await unseal(lock, written) : undefined;
  return list ? JSON.parse(list) : [];
}

/** Add this phone to a bell, or take `gone` off it. `again` hangs it even if nothing changed, as bells only last 60 days. */
export async function hang(where: Where, device?: Device, gone?: string, again = false): Promise<void> {
  const mine = await myBell(where);
  if (!mine) return;
  const name = mine.keys.sign.rawPublicKey();
  const before = await devicesOn(name, mine.lock);
  const after = [...(device ? [device] : []), ...before.filter(({ url }) => url !== device?.url && url !== gone)];
  while (JSON.stringify(after).length > 1900) after.pop(); // The newest few phones.
  if (!again && JSON.stringify(after) === JSON.stringify(before)) return;
  const written = bytes(after.length ? await seal(mine.lock, JSON.stringify(after)) : new Uint8Array());
  await carry(async () => {
    const number = whole(BigInt(Date.now()), 'u64');
    const message = nativeToScVal([nativeToScVal('bell', { type: 'symbol' }), person(live.doorbell), bytes(name), number, written]);
    return [live.doorbell, 'hang', [bytes(name), number, written, bytes(mine.keys.sign.sign(message.toXdr()))]];
  }).done;
}

/** The same for everything this person has tagged, and every item they are returning. */
export async function hangAll(me: string, tags: Mine[], device?: Device, gone?: string, again = false): Promise<void> {
  const finds = await myFinds(me);
  const open = await Promise.all(finds.map(async (find) => { const tag = await read(bytes(toBytes(find.id))); return tag?.finder === me && tag.claims === find.claim ? find : undefined; }));
  const all: Where[] = [...tags.map(({ secret }) => ({ secret })), ...open.filter((find) => find !== undefined)];
  await Promise.all(all.map((where) => hang(where, device, gone, again).catch(console.error)));
}

/** `note`: a message. `found`: they have it. `drop`: they can't return it. `paid`: go and look. */
export type News = { kind: 'note' | 'found' | 'drop' | 'paid'; text?: string };
/** Ring the other side. The owner's bell needs the sticker's secret, which the finder has. */
export async function ring(id: string, claim: number, me: string, news: News, secret?: string): Promise<void> {
  const [keys, now] = await Promise.all([chatKeys(id), chat(id, claim)]);
  if (!now) return;
  const fromOwner = now.finder !== me;
  if (!fromOwner && !secret) return;
  const lock = fromOwner ? await lockFor(keys, id, claim, now.owner_side.keys.seal, now.finder_side.keys.seal, true) : await bellKey(secret!);
  const devices = await devicesOn((fromOwner ? now.finder_side : now.owner_side).keys.sign, lock);
  await Promise.all(devices.map(async (device) => {
    const body = toText(await lockNews(device, { ...news, id, claim }));
    await fetch('/api/ring', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ to: device.url, body }) });
  }));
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
