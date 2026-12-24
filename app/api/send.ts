// Pays the network fee, so nobody using Veetag has to hold XLM. It never holds
// anyone's money: every call it sends was already signed by the person's own
// passkey, or for a message by their chat key. Stellar checks that signature,
// not this service.
import {
  Account,
  Address,
  hash,
  Keypair,
  Networks,
  Operation,
  rpc,
  scValToNative,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk';
import live from '../src/chain/testnet.json' with { type: 'json' };
import { addressOf, fromVeetag, hasSeed, limiter, NO_SEED, seed } from './_guard.ts';

const server = new rpc.Server('https://soroban-testnet.stellar.org');
const networkPassphrase = Networks.TESTNET;
const accountCode = 'c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1';
const MAX_FEE = 60_000_000n; // 6 test XLM. Most calls cost a tiny part of that, but once a month one also pays a contract's rent.
const passkeyChecker = 'CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F';
const RENT = 5_000_000n; // Half a test XLM, for when more has to be kept than the trial saw.
const TIP = '20000'; // Offer more than the minimum, so a busy network doesn't leave people waiting.
const LANES = 24; // One account can only send one transaction at a time.

/** The only things this service pays for. */
const allowed: Record<string, string[]> = {
  [live.veetag]: [
    'register',
    'add_reward',
    'found',
    'drop_claim',
    'pay',
    'take_back',
    'leave_note',
    'change_keys',
    'retire',
  ],
  [live.doorbell]: ['hang'],
  [live.testDollars]: ['collect'],
  [live.token]: ['transfer'],
};

/** A call to one of our contracts, or a new wallet of exactly the kind the app makes. */
function allows(func: xdr.HostFunction): boolean {
  try {
    if (func.type === 'hostFunctionTypeInvokeContract') return isOurs(func.invokeContract);
    return func.type === 'hostFunctionTypeCreateContractV2' && isWallet(func.createContractV2);
  } catch {
    return false; // Malformed.
  }
}
const isOurs = ({ contractAddress, functionName }: xdr.InvokeContractArgs) =>
  !!allowed[Address.fromScAddress(contractAddress).toString()]?.includes(functionName.toString());

/** The known code, one passkey as its only signer, and nothing else. */
function isWallet({ executable, constructorArgs }: xdr.CreateContractArgsV2): boolean {
  if (executable.type !== 'contractExecutableWasm') return false;
  if (Buffer.from(executable.wasmHash.toBytes()).toString('hex') !== accountCode) return false;
  const [signers, policies] = constructorArgs.map((arg) => scValToNative(arg));
  if (signers?.length !== 1 || Object.keys(policies ?? {}).length) return false;
  const [kind, checker, key] = signers[0];
  return kind === 'External' && checker === passkeyChecker && key.length < 1200;
}

const tooMany = limiter(30);

const lane = (n: number) => Keypair.fromRawEd25519Seed(hash(new TextEncoder().encode(`${seed}:${n}`)));

/** The lane's account, opened with free test XLM the first time it is used. */
async function open(key: Keypair): Promise<Account> {
  try {
    return await server.getAccount(key.publicKey());
  } catch {
    await fetch(`https://friendbot.stellar.org?addr=${key.publicKey()}`);
    return server.getAccount(key.publicKey());
  }
}

/** How long the host lets one request run, in seconds. */
export const maxDuration = 60;

const refuse = (status: number, error: string) => Response.json({ success: false, error }, { status });
const BUSY = 'Stellar is busy. Try again.';

/** Opens one lane that isn't yet, so nobody has to wait for that in the middle of something. */
async function openNext(): Promise<void> {
  const lanes = Array.from({ length: LANES }, (_, n) => lane(n));
  const keys = lanes.map((key) => xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId: key.xdrAccountId() })));
  const { entries } = await server.getLedgerEntries(...keys);
  const opened = new Set(entries.map(({ key }) => key.toXdr('base64')));
  const next = lanes.find((_, n) => !opened.has(keys[n].toXdr('base64')));
  if (next) await open(next);
}

/** The app calls this when it opens, so the first real request finds the service awake. */
export async function GET(): Promise<Response> {
  if (hasSeed) await openNext().catch(console.error);
  return new Response('ok');
}

export async function POST(request: Request): Promise<Response> {
  if (!hasSeed) return refuse(500, NO_SEED);
  if (!fromVeetag(request)) return refuse(403, 'Only Veetag can use this.');
  if (tooMany(addressOf(request))) return refuse(429, 'Too many tries. Wait a minute.');
  const words = await request.text();
  if (words.length > 40_000) return refuse(413, 'That request is too big.');
  const action = readAction(words);
  if (!action) return refuse(400, 'That request could not be read.');
  if (!allows(action.func)) return refuse(403, 'Veetag only pays for its own actions.');
  // Never let a caller borrow the sponsor's own signature.
  if (action.auth.some(({ credentials }) => credentials.type === 'sorobanCredentialsSourceAccount'))
    return refuse(403, 'Every action needs its own signature.');
  return send(action);
}

/** One thing to do on Stellar, and the signatures that allow it. */
type Action = { func: xdr.HostFunction; auth: xdr.SorobanAuthorizationEntry[] };

function readAction(words: string): Action | undefined {
  try {
    const { func, auth } = JSON.parse(words) as { func: string; auth: string[] };
    if (auth.length > 4) return undefined;
    return {
      func: xdr.HostFunction.fromXdr(func, 'base64'),
      auth: auth.map((entry) => xdr.SorobanAuthorizationEntry.fromXdr(entry, 'base64')),
    };
  } catch {
    return undefined;
  }
}

/**
 * Two actions can touch the same thing at once: two tags made together, or both people in
 * a chat writing at the same moment. Whichever lands second finds a little more there than
 * when it was tried out, and Stellar stops it for going over. So ask for a bit extra. What
 * isn't used of the fee mostly comes back.
 */
function leaveRoom({ transactionData }: rpc.Api.SimulateTransactionSuccessResponse) {
  const { resources, resourceFee } = transactionData.build();
  const { instructions, diskReadBytes, writeBytes } = resources;
  transactionData
    .setResources(Math.ceil(instructions * 1.2), diskReadBytes + 1000, writeBytes + 1000)
    .setResourceFee((resourceFee * 3n) / 2n + RENT);
}

/** Tries it out, then sends it from the first lane that is free. */
async function send(action: Action): Promise<Response> {
  const draft = (from: Account) =>
    new TransactionBuilder(from, { fee: TIP, networkPassphrase })
      .addOperation(Operation.invokeHostFunction(action))
      .setTimeout(60)
      .build();
  const first = Math.floor(Math.random() * LANES);
  // Trying it out doesn't need the lane's place in line, so both questions go out together.
  let account: Promise<Account> | undefined = open(lane(first));
  account.catch(() => {});
  let trial: rpc.Api.SimulateTransactionResponse;
  try {
    // `enforce` tries it with exactly the signatures it came with. Without it Stellar
    // would say what is missing, and this service could end up signing for itself.
    trial = await server.simulateTransaction(draft(new Account(lane(first).publicKey(), '0')), undefined, 'enforce');
  } catch (error) {
    console.error(error);
    return refuse(503, BUSY);
  }
  if (rpc.Api.isSimulationError(trial)) return refuse(422, trial.error);
  leaveRoom(trial);
  for (let attempt = 0; attempt < 4; attempt++) {
    const key = lane((first + attempt) % LANES);
    try {
      const tx = rpc.assembleTransaction(draft(await (account ?? open(key))), trial).build();
      if (BigInt(tx.fee) > MAX_FEE) return refuse(422, 'That action costs too much to send.');
      tx.sign(key);
      const { status, hash: sent } = await server.sendTransaction(tx);
      // The phone watches Stellar for the result itself, so it never has to take our word for it.
      if (status === 'PENDING' || status === 'DUPLICATE') return Response.json({ success: true, hash: sent });
      // Another request took this lane's turn. Use the next lane.
    } catch (error) {
      console.error(error);
    }
    account = undefined;
  }
  return refuse(503, BUSY);
}
