// Notifications. Each side of a chat hangs a bell on Stellar with its phone's address
// on it. The owner's can be read by whoever holds the sticker, the finder's only by
// the owner. Hanging one needs no fingerprint: the chat key signs it.
import { xdr } from '@stellar/stellar-sdk';
import { toBytes, toText } from '../bytes.ts';
import { type Device, lockFor } from '../ring/lock.ts';
import { purseWords } from '../ring/purse.ts';
import { readWord } from '../said.ts';
import { carry } from './act.ts';
import { type Change, devicesOn, noticeFor } from './bell.ts';
import { saidAt, type Word } from './bundle.ts';
import { type Find, myFinds, type Note } from './chats.ts';
import type { Keys } from './keys.ts';
import { allDone } from './line.ts';
import { chat, lockTo } from './note.ts';
import { chatKeys } from './passkey.ts';
import { keyFrom, seal, unseal } from './seal.ts';
import { nameOf, read } from './sticker.ts';
import type { Mine } from './tags.ts';
import live from './testnet.json' with { type: 'json' };
import { bytes } from './values.ts';

/** A tag this person owns, or a thing they found. */
export type Where = { secret: string } | Find;
const ownerLock = (secret: string) => keyFrom(toBytes(secret), 'bell');

/** This phone's own bell: the key it is hung with, and what locks it. */
async function myBell(where: Where): Promise<{ keys: Keys; lock: CryptoKey } | undefined> {
  if ('secret' in where) return { keys: await chatKeys(nameOf(where.secret)), lock: await ownerLock(where.secret) };
  const { id, claim } = where;
  const [keys, now] = await Promise.all([chatKeys(id), chat(id, claim)]);
  return now && { keys, lock: await lockTo(keys, id, claim, now, false) };
}

/**
 * The bell for money, which our server rings once it has seen the payment on Stellar. Only it
 * can write on that one, so it is shown a signature from a chat of theirs, and hands back
 * what to hang.
 */
async function purseNotice(me: string, place: Where, change: Change): Promise<xdr.ScVal | undefined> {
  const [id, claim] = 'secret' in place ? [nameOf(place.secret)] : [place.id, place.claim];
  const { sign } = await chatKeys(id);
  const words = JSON.stringify({ me, id, claim, at: Date.now(), ...change });
  const { notice } = await askPurse({ step: 'hang', words, proof: toText(sign.sign(purseWords(words))) });
  return notice ? xdr.ScVal.fromXdr(notice, 'base64') : undefined;
}
async function askPurse(body: object): Promise<{ notice?: string }> {
  const answer = await fetch('/api/purse', {
    method: 'POST',
    keepalive: true, // Goes out even if they close Veetag right after.
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!answer.ok) throw new Error((await answer.json()).error);
  return answer.json();
}
/** Money is on its way to someone. Our server waits until it lands, and tells them. */
export const tellThem = (hash: string) => askPurse({ step: 'tell', hash });

const AT_ONCE = 10; // How many bells fit in one transaction, with room to spare.

/**
 * Write this phone's address on these bells, or take it off. It reads each one first and
 * only writes where something is missing, so it can run as often as we like. Comes back
 * once Stellar has taken it all, and from then on the app can be closed. `done` is when
 * the other side can ring it.
 */
export async function hang(me: string, places: Where[], change: Change): Promise<{ done: Promise<unknown> }> {
  const forChat = async (where: Where) => {
    const mine = await myBell(where);
    return mine && noticeFor(mine.keys.sign, mine.lock, change);
  };
  const mine = places.find((where) => 'secret' in where) ?? places[0]; // Any of them shows who this is.
  const forMoney = mine && purseNotice(me, mine, change).catch(console.error);
  const written = await Promise.all([forMoney, ...places.map(forChat)]);
  const notices = written.filter((one) => !!one);
  const batches = Array.from({ length: Math.ceil(notices.length / AT_ONCE) }, (_, i) =>
    notices.slice(i * AT_ONCE, (i + 1) * AT_ONCE),
  );
  const all = batches.map((batch) => carry(live.doorbell, 'hang', async () => [xdr.ScVal.scvVec(batch)]));
  const done = Promise.all(all.map((one) => one.done));
  done.catch(console.error);
  await Promise.all(all.map(({ sent }) => sent));
  return { done };
}

/** Everything this person has tagged, and every item they are returning, one said a second ago included. */
export async function bellsOf(me: string, tags: Mine[]): Promise<Where[]> {
  await allDone();
  const stillMine = async ({ id, claim }: Find) => {
    const tag = await read(bytes(toBytes(id)));
    return tag?.finder === me && tag.claims === claim;
  };
  const finds = await myFinds(me);
  const holding = await Promise.all(finds.map(stillMine));
  return [...finds.filter((_, i) => holding[i]), ...tags];
}

/**
 * `note`: a message. `found`: they have it. `drop`: they can't return it. Money isn't here:
 * only our server can say that some has arrived, in api/purse.ts. `key` and `proof` let the other phone show a message before Stellar has it.
 */
export type News = { kind: 'note' | 'found' | 'drop'; text?: string; key?: string; proof?: string };

/** Ring one device. Its push service says whether it knows the address. */
export async function ringDevice(device: Device, news: object): Promise<boolean> {
  const body = toText(await lockFor(device, news));
  const answer = await fetch('/api/ring', {
    method: 'POST',
    keepalive: true, // Goes out even if they close Veetag right after.
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ to: device.url, body }),
  });
  return answer.ok && (await answer.json()).rang;
}

/** The other side's phones. The owner's bell needs only the tag, so it rings before a new chat is even final. */
async function listeners({ id, claim }: Find, me: string, secret?: string): Promise<Device[]> {
  const tag = await read(bytes(toBytes(id)));
  if (!tag) return [];
  if (tag.owner !== me) return secret ? devicesOn(tag.ownerSign, await ownerLock(secret)) : [];
  const [keys, now] = await Promise.all([chatKeys(id), chat(id, claim)]);
  return now ? devicesOn(now.finder_side.keys.sign, await lockTo(keys, id, claim, now, true)) : [];
}

const FRESH = 60_000;
type Asked<T> = { at: number; answer: Promise<T> };
const phones = new Map<string, Asked<Device[]>>();
/** Who to ring, looked up at most once a minute. Asking when a chat opens makes the first message quick. */
export function getReady(find: Find, me: string, secret?: string): Promise<Device[]> {
  const slot = `${me} ${find.id} ${find.claim}`;
  const before = phones.get(slot);
  if (before && Date.now() - before.at < FRESH) return before.answer;
  const answer = listeners(find, me, secret);
  phones.set(slot, { at: Date.now(), answer });
  // Nobody there, or no answer: look again next time.
  answer.then((found) => found.length || phones.delete(slot)).catch(() => phones.delete(slot));
  return answer;
}

/** Ring the other side. The owner's bell needs the sticker's secret, which the finder has. Says if any phone was reached. */
export async function ring(find: Find, me: string, news: News, secret?: string): Promise<boolean> {
  const devices = await getReady(find, me, secret);
  const rang = await Promise.all(devices.map((device) => ringDevice(device, { ...news, ...find })));
  if (rang.includes(false)) phones.delete(`${me} ${find.id} ${find.claim}`); // An address has changed.
  return rang.includes(true);
}

const locks = new Map<string, { lock: CryptoKey; amOwner: boolean }>();
/** The key only the two sides of this chat have. */
async function chatLockOf({ id, claim }: Find, me: string) {
  const slot = `${me} ${id} ${claim}`;
  const before = locks.get(slot);
  if (before) return before;
  const [keys, now] = await Promise.all([chatKeys(id), chat(id, claim)]);
  if (!now) return undefined;
  const amOwner = now.finder !== me;
  const made = { lock: await lockTo(keys, id, claim, now, amOwner), amOwner };
  locks.set(slot, made);
  return made;
}
const about = async (fromOwner: boolean, { key, text }: Word) =>
  `${fromOwner} ${key} ${toText(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))))}`;

/** Shows that a message came from the other side of this chat, and from nobody else who can ring. */
export async function vouch(find: Find, me: string, word: Word): Promise<string | undefined> {
  const mine = await chatLockOf(find, me);
  return mine && toText(await seal(mine.lock, await about(mine.amOwner, word)));
}

/** A message straight from a notification, if it is really from the other side. */
export async function hear(find: Find, me: string, word: Word, proof: string): Promise<Note | undefined> {
  const mine = await chatLockOf(find, me);
  if (!mine) return undefined;
  if ((await unseal(mine.lock, toBytes(proof))) !== (await about(!mine.amOwner, word))) {
    locks.delete(`${me} ${find.id} ${find.claim}`); // They may have a new phone, with new keys.
    return undefined;
  }
  return {
    fromOwner: !mine.amOwner,
    at: saidAt(word.key, Math.floor(Date.now() / 1000)),
    key: word.key,
    ...readWord(word.text, !mine.amOwner),
  };
}
