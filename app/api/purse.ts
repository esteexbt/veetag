// Tells people when money reaches them. It believes nobody: it waits until Stellar shows the
// payment, and signs what it saw, so a phone can tell a real one from a fake. Where to ring
// is written on Stellar and locked, so this keeps nothing.
import { hash as digest, Keypair, StrKey } from '@stellar/stellar-sdk';
import { toBytes } from '../src/bytes.ts';
import { type Change, devicesOn, noticeFor } from '../src/chain/bell.ts';
import { paymentsIn } from '../src/chain/history.ts';
import { server } from '../src/chain/network.ts';
import { chat } from '../src/chain/note.ts';
import { keyFrom } from '../src/chain/seal.ts';
import { read } from '../src/chain/sticker.ts';
import { bytes } from '../src/chain/values.ts';
import { type Device, lockFor } from '../src/ring/lock.ts';
import { type Payment, paidWords, purseWords } from '../src/ring/purse.ts';
import { money } from '../src/words.ts';
import { addressOf, fromVeetag, hasSeed, limiter, NO_SEED, seed } from './_guard.ts';
import { isService, post, signed } from './_push.ts';

/** How long the host lets one request run, in seconds. */
export const maxDuration = 60;

const MINUTE = 60_000;
const tooMany = limiter(30);
const refuse = (status: number, error: string) => Response.json({ error }, { status });

export const GET = () => new Response('ok');

export async function POST(request: Request): Promise<Response> {
  if (!hasSeed) return refuse(500, NO_SEED);
  if (!fromVeetag(request)) return refuse(403, 'Only Veetag can use this.');
  if (tooMany(addressOf(request))) return refuse(429, 'Too many. Wait a minute.');
  const asked = readRequest(await request.text());
  try {
    if (asked.step === 'hang') return await hang(asked);
    if (asked.step === 'tell') return await tell(asked);
  } catch (error) {
    console.error(error);
    return refuse(503, 'Stellar is not answering.');
  }
  return refuse(400, 'That request could not be read.');
}

type Hang = { step: 'hang'; words: string; proof: string };
type Tell = { step: 'tell'; hash: string };
function readRequest(text: string): Hang | Tell | { step?: undefined } {
  try {
    const { step, words, proof, hash } = JSON.parse(text.slice(0, 4000));
    if (step === 'hang' && typeof words === 'string' && /^[\w-]{86}$/.test(proof)) return { step, words, proof };
    if (step === 'tell' && /^[0-9a-f]{64}$/.test(hash)) return { step, hash };
  } catch {
    // Not one of ours.
  }
  return {};
}

/** The bell for one wallet's money: a key only this server can work out, and what locks it. */
async function purse(owner: string): Promise<{ key: Keypair; lock: CryptoKey }> {
  const secret = digest(new TextEncoder().encode(`${seed}:purse:${owner}`));
  return { key: Keypair.fromRawEd25519Seed(secret), lock: await keyFrom(secret, 'purse') };
}

type Asked = Change & { me: string; id: string; claim?: number; at: number };
/** What to write on someone's bell, if it is really them asking. Their phone hangs it with its others. */
async function hang({ words, proof }: Hang): Promise<Response> {
  const { me, id, claim, at, device, gone, again }: Asked = JSON.parse(words);
  if (Math.abs(Date.now() - at) > 5 * MINUTE) return refuse(409, 'That is too old. Check the clock on your phone.');
  if (device && !isDevice(device)) return refuse(400, 'That is not a phone we can ring.');
  const signer = await signerOf(me, id, claim);
  if (!signer?.verify(purseWords(words), toBytes(proof))) return refuse(403, 'That is not your wallet.');
  const { key, lock } = await purse(me);
  const notice = await noticeFor(key, lock, { device, gone, again });
  return Response.json({ notice: notice?.toXdr('base64') });
}
const isDevice = ({ url, key, auth }: Device) =>
  URL.canParse(url) && isService(new URL(url)) && /^[\w-]{87}$/.test(key) && /^[\w-]{22}$/.test(auth);

/**
 * The key this wallet's owner writes to a chat with. They named it on Stellar with their
 * fingerprint, so its signature stands for theirs and they aren't asked again.
 */
async function signerOf(me: string, id: string, claim?: number): Promise<Keypair | undefined> {
  const tag = claim === undefined ? await read(bytes(toBytes(id))) : undefined;
  const talk = claim === undefined ? undefined : await chat(id, claim);
  const raw = tag?.owner === me ? tag.ownerSign : talk?.finder === me ? talk.finder_side.keys.sign : undefined;
  return raw && Keypair.fromPublicKey(StrKey.encodeEd25519PublicKey(raw));
}

const told = new Set<string>(); // Payments this server has already passed on.
/** Waits for a payment to land, and rings whoever it went to. */
async function tell({ hash }: Tell): Promise<Response> {
  if (told.has(hash)) return Response.json({ rang: 0 });
  if (told.size > 5000) told.clear();
  told.add(hash);
  const tx = await server.pollTransaction(hash, { attempts: 60, sleepStrategy: () => 500 });
  if (tx.status !== 'SUCCESS' || Date.now() - tx.createdAt * 1000 > 10 * MINUTE)
    return refuse(409, 'No such payment just now.');
  const payments = paymentsIn(tx.events.contractEventsXdr.flat());
  const rang = await Promise.all(
    payments.map(({ kind, to, amount }) => ringAll(to, { kind, amount: money(amount), hash })),
  );
  return Response.json({ rang: rang.flat().filter(Boolean).length });
}

async function ringAll(to: string, payment: Payment): Promise<boolean[]> {
  const { key, lock } = await purse(to);
  const devices = await devicesOn(key.rawPublicKey(), lock);
  return Promise.all(
    devices.map(async (device) => {
      const news = { ...payment, proof: signed(paidWords(payment, device.url)) };
      return (await post({ to: new URL(device.url), body: await lockFor(device, news) })).ok;
    }),
  );
}
