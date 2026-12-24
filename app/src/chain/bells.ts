// Notifications. Each side of a chat hangs a bell on Stellar with its phone's address
// on it. The owner's can be read by whoever holds the sticker, the finder's only by
// the owner. Hanging one needs no fingerprint: the chat key signs it.
import { scValToNative } from '@stellar/stellar-sdk';
import { toBytes, toText } from '../bytes.ts';
import { type Device, lockFor } from '../ring/lock.ts';
import { carry } from './act.ts';
import { type Find, myFinds } from './chats.ts';
import type { Keys } from './keys.ts';
import { ask } from './network.ts';
import { chat, lockTo } from './note.ts';
import { chatKeys } from './passkey.ts';
import { keyFrom, seal, unseal } from './seal.ts';
import { nameOf, read } from './sticker.ts';
import type { Mine } from './tags.ts';
import live from './testnet.json' with { type: 'json' };
import { bytes, message, person, symbol, whole } from './values.ts';

/** A tag this person owns, or a thing they found. */
export type Where = { secret: string } | Find;
/** `gone` is an old address to take off. `again` hangs the bell even if nothing changed, as bells only last 60 days. */
export type Change = { device?: Device; gone?: string; again?: boolean };

const ROOM = 1900; // How many letters fit on one bell.
const ownerLock = (secret: string) => keyFrom(toBytes(secret), 'bell');

/** This phone's own bell: the key it is hung with, and what locks it. */
async function myBell(where: Where): Promise<{ keys: Keys; lock: CryptoKey } | undefined> {
  if ('secret' in where) return { keys: await chatKeys(nameOf(where.secret)), lock: await ownerLock(where.secret) };
  const { id, claim } = where;
  const [keys, now] = await Promise.all([chatKeys(id), chat(id, claim)]);
  return now && { keys, lock: await lockTo(keys, id, claim, now, false) };
}

async function devicesOn(bell: Uint8Array, lock: CryptoKey): Promise<Device[]> {
  const written: Uint8Array = scValToNative(await ask(live.doorbell, 'read', [bytes(bell)]));
  const list = written.length ? await unseal(lock, written) : undefined;
  return list ? JSON.parse(list) : [];
}

/** Add this phone to a bell, or take an old address off it. */
export async function hang(where: Where, { device, gone, again }: Change): Promise<void> {
  const mine = await myBell(where);
  if (!mine) return;
  const name = mine.keys.sign.rawPublicKey();
  const before = await devicesOn(name, mine.lock);
  const others = before.filter(({ url }) => url !== device?.url && url !== gone);
  const after = device ? [device, ...others] : others;
  while (JSON.stringify(after).length > ROOM) after.pop(); // The newest few phones.
  if (!again && JSON.stringify(after) === JSON.stringify(before)) return;
  const written = bytes(after.length ? await seal(mine.lock, JSON.stringify(after)) : new Uint8Array());
  await carry(live.doorbell, 'hang', async () => {
    const number = whole(BigInt(Date.now()), 'u64');
    const signed = mine.keys.sign.sign(message(symbol('bell'), person(live.doorbell), bytes(name), number, written));
    return [bytes(name), number, written, bytes(signed)];
  }).done;
}

/** The same for everything this person has tagged, and every item they are returning. */
export async function hangAll(me: string, tags: Mine[], change: Change): Promise<void> {
  const stillMine = async ({ id, claim }: Find) => {
    const tag = await read(bytes(toBytes(id)));
    return tag?.finder === me && tag.claims === claim;
  };
  const finds = await myFinds(me);
  const holding = await Promise.all(finds.map(stillMine));
  const all: Where[] = [...tags, ...finds.filter((_, i) => holding[i])];
  await Promise.all(all.map((where) => hang(where, change).catch(console.error)));
}

/** `note`: a message. `found`: they have it. `drop`: they can't return it. `paid`: go and look. */
export type News = { kind: 'note' | 'found' | 'drop' | 'paid'; text?: string };

/** Ring the other side. The owner's bell needs the sticker's secret, which the finder has. */
export async function ring({ id, claim }: Find, me: string, news: News, secret?: string): Promise<void> {
  const [keys, now] = await Promise.all([chatKeys(id), chat(id, claim)]);
  if (!now) return;
  const fromOwner = now.finder !== me;
  if (!fromOwner && !secret) return;
  const lock = fromOwner ? await lockTo(keys, id, claim, now, true) : await ownerLock(secret!);
  const devices = await devicesOn((fromOwner ? now.finder_side : now.owner_side).keys.sign, lock);
  await Promise.all(
    devices.map(async (device) => {
      const body = toText(await lockFor(device, { ...news, id, claim }));
      await fetch('/api/ring', {
        method: 'POST',
        keepalive: true, // Goes out even if they close Veetag right after.
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ to: device.url, body }),
      });
    }),
  );
}
