// The other person, for anyone who wants to try being a finder. It loses a bag just for
// them, answers their message and pays them. Everything it does is a real action on the
// test network, signed by accounts of our own that hold nothing but test money.
import {
  Address,
  Asset,
  BASE_FEE,
  contract,
  hash,
  Keypair,
  Networks,
  Operation,
  scValToNative,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk';
import { toText } from '../src/bytes.ts';
import { type Keys, keysFrom, shown } from '../src/chain/keys.ts';
import { network, type Step, server } from '../src/chain/network.ts';
import { chat, noteFor } from '../src/chain/note.ts';
import { bytesFrom } from '../src/chain/seal.ts';
import { idOf, look, nameOf, PRACTICE, prove, type State, stateIn } from '../src/chain/sticker.ts';
import live from '../src/chain/testnet.json' with { type: 'json' };
import { bytes, person, symbol, units } from '../src/chain/values.ts';
import { addressOf, fromVeetag, hasSeed, limiter, NO_SEED, seed } from './_guard.ts';

const REWARD = 100_000_000n; // Ten test dollars.
const STOCK = 12; // How many bags to keep lost and waiting, so nobody has to wait for one.
const HANDS = 4; // How many owners can lose one at the same time.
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
    if (step === 'lose') return Response.json({ secret: await getBag() });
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

// Each owner has one bag, which it loses again every time it comes back. An owner can only
// do one thing at a time, so two people are never kept waiting by the same one. They all
// follow from the one secret.
const OWNERS = 150;
type Owner = { key: Keypair; bag: string };
let all: Owner[] | undefined;
function owners(): Owner[] {
  const made = (words: string) => hash(new TextEncoder().encode(`${seed}:${words}`));
  all ??= Array.from({ length: OWNERS }, (_, n) => ({
    key: Keypair.fromRawEd25519Seed(made(`owner:${n}`)),
    bag: toText(made(`bag:${n}`)),
  }));
  return all;
}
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

const balanceIn = (entry: xdr.LedgerEntryData) => (entry.type === 'trustline' ? BigInt(entry.trustLine.balance) : 0n);

/** One question to Stellar about every owner. Gives what it answered for each, in the same order. */
async function askAll(keyFor: (owner: Owner) => xdr.LedgerKey): Promise<(xdr.LedgerEntryData | undefined)[]> {
  const keys = owners().map(keyFor);
  const { entries } = await server.getLedgerEntries(...keys);
  const found = new Map(entries.map(({ key, val }) => [key.toXdr('base64'), val]));
  return keys.map((key) => found.get(key.toXdr('base64')));
}

type Shelf = { owner: Owner; tag?: State };
/** Every owner and what has happened to its bag. */
async function shelf(): Promise<Shelf[]> {
  const contract = Address.fromString(live.veetag).toScAddress();
  const found = await askAll(({ bag }) => {
    const key = xdr.ScVal.scvVec([symbol('Tag'), idOf(bag)]);
    return xdr.LedgerKey.contractData(
      new xdr.LedgerKeyContractData({ contract, key, durability: xdr.ContractDataDurability.persistent }),
    );
  });
  return owners().map((owner, n) => {
    const entry = found[n];
    return { owner, tag: entry?.type === 'contractData' ? stateIn(scValToNative(entry.contractData.val)) : undefined };
  });
}
/** Lost, with its reward on it, and nobody on their way with it. */
export const isWaiting = (tag: State | undefined, now: number) =>
  !!tag && tag.reward >= REWARD && (!tag.finder || tag.claimEnds < now);
/** Back with its owner, or never lost. */
const isHome = (tag: State | undefined) => !tag || (tag.reward === 0n && !tag.finder);
const waitingIn = (bags: Shelf[]) => bags.filter(({ tag }) => isWaiting(tag, Date.now() / 1000));

/** Open one more owner: an account, room for the test dollars, and the first fifty. */
async function open({ key: owner }: Owner): Promise<void> {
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

/** In any order, as another server may be choosing at the same moment. */
function shuffled<T>(list: T[]): T[] {
  const dealt = list.map((one) => ({ one, at: Math.random() }));
  return dealt.sort((a, b) => a.at - b.at).map(({ one }) => one);
}

/** When this server last gave each bag to someone, so two people don't get the same one. */
const givenAt = new Map<string, number>();
/** A bag that is already lost, or one lost right now if they have all been picked up. */
async function getBag(): Promise<string> {
  const bags = await shelf();
  const last = ({ owner }: Shelf) => givenAt.get(owner.bag) ?? 0;
  const [first] = shuffled(waitingIn(bags)).sort((a, b) => last(a) - last(b));
  const bag = first ? first.owner.bag : await loseOne(bags);
  givenAt.set(bag, Date.now());
  return bag;
}

/** Lose one more, trying another owner if somebody else's server was using that one. */
async function loseOne(bags: Shelf[]): Promise<string> {
  for (const next of (await readyToLose(bags)).slice(0, 3)) {
    const lost = await lose(next).catch(console.error);
    if (lost) return lost;
  }
  throw new Error('No owner could lose a bag');
}

/** Keeps enough of them lost and waiting for whoever comes next. Gives how many there are. */
async function restock(): Promise<number> {
  const bags = await shelf();
  const waiting = waitingIn(bags).length;
  const short = Math.min(HANDS, STOCK - waiting);
  if (short <= 0) return waiting;
  const lost = await Promise.all(
    (await readyToLose(bags)).slice(0, short).map((next) => lose(next).catch((error) => console.error(error))),
  );
  return waiting + lost.filter(Boolean).length;
}

/** Owners who have their bag, those with money for a reward first, and then those who are new. */
type Ready = Shelf & { balance?: bigint };
async function readyToLose(bags: Shelf[]): Promise<Ready[]> {
  const purses = await askAll(({ key }) => {
    const at = new xdr.LedgerKeyTrustLine({ accountId: key.xdrAccountId(), asset: dollar.toTrustLineXdrObject() });
    return xdr.LedgerKey.trustline(at);
  });
  const home = bags
    .map((one, n): Ready => ({ ...one, balance: purses[n] && balanceIn(purses[n]) }))
    .filter(({ owner, tag }) => isHome(tag) && !atWork.has(owner.bag));
  const rank = ({ balance }: Ready) => (balance === undefined ? 1 : balance >= REWARD ? 0 : 2);
  return shuffled(home).sort((a, b) => rank(a) - rank(b));
}

const atWork = new Set<string>(); // Bags this server is losing right now.
/** Tag the bag if it is new, and lock a reward on it. */
async function lose({ owner, tag, balance }: Ready): Promise<string> {
  const { key, bag } = owner;
  atWork.add(bag);
  try {
    if (balance === undefined) await open(owner);
    else if (balance < REWARD) await collect(key); // Fails if it already has today's.
    if (!tag) {
      const me = key.publicKey();
      const keys = shown(await chatKeysOf(key, nameOf(bag)));
      const proof = prove(bag, 'register', me);
      await act(key, [live.veetag, 'register', [person(me), idOf(bag), bytes(PRACTICE), keys, proof]]);
    }
    await act(key, [live.veetag, 'add_reward', [idOf(bag), units(REWARD)]]);
    return bag;
  } finally {
    atWork.delete(bag);
  }
}

/** A practice bag someone has just said they found, once Stellar knows. */
async function heldBag(secret: string) {
  for (let tries = 0; tries < 20; tries++) {
    const tag = await look(secret);
    const owner = owners().find(({ key }) => key.publicKey() === tag?.owner)?.key;
    if (!tag || !owner) return undefined; // Not ours.
    if (tag.finder) return { owner, finder: tag.finder, claim: tag.claims };
    await wait(800);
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
