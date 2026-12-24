// The other person, for anyone who wants to try being a finder. It loses a bag just for
// them, answers their message and pays them. Everything it does is a real action on the
// test network, signed by accounts of our own that hold nothing but test money.
import {
  Asset,
  BASE_FEE,
  contract,
  hash,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk';
import { type Keys, keysFrom, shown } from '../src/chain/keys.ts';
import { network, type Step, server } from '../src/chain/network.ts';
import { chat, noteFor } from '../src/chain/note.ts';
import { bytesFrom } from '../src/chain/seal.ts';
import { idOf, look, nameOf, PRACTICE, prove } from '../src/chain/sticker.ts';
import live from '../src/chain/testnet.json' with { type: 'json' };
import { bytes, person, units } from '../src/chain/values.ts';
import { newSecret } from '../src/link.ts';
import { addressOf, fromVeetag, hasSeed, limiter, NO_SEED, seed } from './_guard.ts';

const REWARD = 100_000_000n; // Ten test dollars.
const STOCK = 4; // How many owners to keep ready, so people who come together don't wait for each other.
const NOT_YET = "The owner hasn't heard from you yet. Give it a few seconds.";
const THANKS = "Thank you so much, that's my bag! I'm five minutes away.";

/** How long the host lets one request run, in seconds. */
export const maxDuration = 60;

const tooMany = limiter(20);
const refuse = (status: number, error: string) => Response.json({ error }, { status });
const wait = (time: number) => new Promise((done) => setTimeout(done, time));

export const GET = () => new Response('ok');

export async function POST(request: Request): Promise<Response> {
  if (!hasSeed) return refuse(500, NO_SEED);
  if (!fromVeetag(request)) return refuse(403, 'Only Veetag can use this.');
  if (tooMany(addressOf(request))) return refuse(429, 'Too many tries. Wait a minute.');
  const { step, secret } = readRequest(await request.text());
  try {
    if (step === 'lose') return Response.json({ secret: await loseBag() });
    if (step === 'stock') return Response.json({ ready: await restock() });
    if (step === 'answer' && secret) return Response.json({ answered: await answer(secret) });
    if (step === 'pay' && secret) return (await pay(secret)) ? Response.json({ paid: true }) : refuse(409, NOT_YET);
  } catch (error) {
    console.error(error);
    return refuse(503, "That didn't go through. Try again.");
  }
  return refuse(400, 'That request could not be read.');
}

function readRequest(words: string): { step?: string; secret?: string } {
  try {
    const { step, secret } = JSON.parse(words.slice(0, 200));
    return { step, secret: /^[\w-]{43}$/.test(secret) ? secret : undefined };
  } catch {
    return {};
  }
}

// Each owner can only do one thing at a time, and collects its test dollars once a day.
// So there are many of them. They all follow from the one secret.
const OWNERS = 60;
const owners = () =>
  Array.from({ length: OWNERS }, (_, n) =>
    Keypair.fromRawEd25519Seed(hash(new TextEncoder().encode(`${seed}:owner:${n}`))),
  );
const chatKeysOf = async (owner: Keypair, id: string): Promise<Keys> =>
  keysFrom(await bytesFrom(owner.rawSecretKey(), `chat ${id}`));

/** Do something as one of them, and wait until it is final. */
async function act(owner: Keypair, [contractId, method, args]: Step): Promise<void> {
  const tx = await contract.AssembledTransaction.build({
    ...network,
    ...contract.basicNodeSigner(owner, network.networkPassphrase),
    publicKey: owner.publicKey(),
    contractId,
    method,
    args,
    parseResultXdr: (value: xdr.ScVal) => value,
    timeoutInSeconds: 25, // If it isn't in by then, it lost its place to another. Better to know soon.
  });
  await tx.signAndSend({ force: true });
}

const dollar = new Asset(live.assetCode, live.assetIssuer);

/** Every owner that has been opened, with what it holds. One question for all of them. */
async function purses(): Promise<Map<string, bigint>> {
  const all = owners().map((owner) => {
    const at = new xdr.LedgerKeyTrustLine({ accountId: owner.xdrAccountId(), asset: dollar.toTrustLineXdrObject() });
    return { who: owner.publicKey(), key: xdr.LedgerKey.trustline(at) };
  });
  const { entries } = await server.getLedgerEntries(...all.map(({ key }) => key));
  const held = new Map(entries.map(({ key, val }) => [key.toXdr('base64'), balanceIn(val)]));
  return new Map(
    all.flatMap(({ who, key }) => {
      const balance = held.get(key.toXdr('base64'));
      return balance === undefined ? [] : [[who, balance] as const];
    }),
  );
}
const balanceIn = (entry: xdr.LedgerEntryData) => (entry.type === 'trustline' ? BigInt(entry.trustLine.balance) : 0n);

/** Open one more owner: an account, room for the test dollars, and the first fifty. */
async function open(owner: Keypair): Promise<void> {
  await fetch(`https://friendbot.stellar.org?addr=${owner.publicKey()}`);
  const account = await server.getAccount(owner.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: String(Number(BASE_FEE) * 100),
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(Operation.changeTrust({ asset: dollar }))
    .setTimeout(60)
    .build();
  tx.sign(owner);
  const { hash: sent } = await server.sendTransaction(tx);
  const { status } = await server.pollTransaction(sent, { attempts: 30 });
  if (status !== 'SUCCESS') throw new Error(`${owner.publicKey()} could not be opened`);
  await collect(owner);
}
const collect = (owner: Keypair) => act(owner, [live.testDollars, 'collect', [person(owner.publicKey())]]);

/** Owners this server is using right now. Another server may still pick the same one, and then one of them tries again. */
const atWork = new Set<string>();
async function using<T>(owner: Keypair, work: () => Promise<T>): Promise<T> {
  atWork.add(owner.publicKey());
  try {
    return await work();
  } finally {
    atWork.delete(owner.publicKey());
  }
}
const isFree = (owner: Keypair) => !atWork.has(owner.publicKey());

/** Owners who can lose a bag now. */
const readyIn = (all: Map<string, bigint>) =>
  owners().filter((owner) => isFree(owner) && (all.get(owner.publicKey()) ?? 0n) >= REWARD);

/** Makes sure the next few people don't have to wait. Gives how many owners are ready. */
async function restock(): Promise<number> {
  const all = await purses();
  const ready = readyIn(all).length;
  if (ready >= STOCK) return ready;
  await openOne(all);
  return ready + 1;
}

async function openOne(all: Map<string, bigint>): Promise<void> {
  const unopened = owners().find((owner) => isFree(owner) && !all.has(owner.publicKey()));
  await (unopened ? using(unopened, () => open(unopened)) : topUp(all));
}

/** Everyone is open, so it's time for one of them to collect again. */
async function topUp(all: Map<string, bigint>): Promise<void> {
  const poor = owners().filter((owner) => (all.get(owner.publicKey()) ?? 0n) < REWARD);
  for (const owner of poor) {
    const done = await collect(owner).then(
      () => true,
      () => false, // It already has today's.
    );
    if (done) return;
  }
  throw new Error('No owner can collect more today');
}

/** Tag a bag and lock a reward on it. Gives the sticker's secret. */
async function loseBag(): Promise<string> {
  for (let left = 3; ; left--) {
    const all = await purses();
    const ready = readyIn(all);
    try {
      if (ready.length) {
        const owner = ready[Math.floor(Math.random() * ready.length)];
        return await using(owner, () => loseAs(owner));
      }
      await openOne(all);
    } catch (error) {
      if (left <= 1) throw error;
      console.error(error); // Most likely another server was using the same owner.
    }
  }
}

async function loseAs(owner: Keypair): Promise<string> {
  const secret = newSecret();
  const me = owner.publicKey();
  const keys = shown(await chatKeysOf(owner, nameOf(secret)));
  await act(owner, [
    live.veetag,
    'register',
    [person(me), idOf(secret), bytes(PRACTICE), keys, prove(secret, 'register', me)],
  ]);
  await act(owner, [live.veetag, 'add_reward', [idOf(secret), units(REWARD)]]);
  return secret;
}

/** A practice bag someone has just said they found, once Stellar knows. */
async function heldBag(secret: string) {
  for (let tries = 0; tries < 8; tries++) {
    const tag = await look(secret);
    const owner = owners().find((one) => one.publicKey() === tag?.owner);
    if (!tag || !owner) return undefined; // Not ours.
    if (tag.finder) return { owner, finder: tag.finder, claim: tag.claims };
    await wait(2000);
  }
}

/** Writes back, once. */
async function answer(secret: string): Promise<boolean> {
  const bag = await heldBag(secret);
  if (!bag) return false;
  const id = nameOf(secret);
  const now = await chat(id, bag.claim);
  if (!now || now.notes.some((note) => note.from_owner)) return false;
  const keys = await chatKeysOf(bag.owner, id);
  await act(bag.owner, [live.veetag, 'leave_note', await noteFor(keys, id, now, true, THANKS)]);
  return true;
}

/** Pays whoever is holding the bag. */
async function pay(secret: string): Promise<boolean> {
  const bag = await heldBag(secret);
  if (!bag) return false;
  await act(bag.owner, [live.veetag, 'pay', [idOf(secret), person(bag.finder)]]);
  return true;
}
