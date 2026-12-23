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

const server = new rpc.Server('https://soroban-testnet.stellar.org');
const networkPassphrase = Networks.TESTNET;
const accountCode = 'c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1';
const MAX_FEE = 20_000_000n; // 2 test XLM, far above what any of these calls cost.
const passkeyChecker = 'CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F';
const TIP = '20000'; // Offer more than the minimum, so a busy network doesn't leave people waiting.
const LANES = 8; // One account can only send one transaction at a time.

/** The only things this service pays for. */
const allowed: Record<string, string[]> = {
  [live.veetag]: ['register', 'add_reward', 'found', 'drop_claim', 'pay', 'take_back', 'leave_note', 'change_keys', 'retire'],
  [live.doorbell]: ['hang'],
  [live.testDollars]: ['collect'],
  [live.token]: ['transfer'],
};

function allows(func: xdr.HostFunction): boolean {
  if (func.type === 'hostFunctionTypeInvokeContract') {
    const { contractAddress, functionName } = func.invokeContract;
    return !!allowed[Address.fromScAddress(contractAddress).toString()]?.includes(functionName.toString());
  }
  if (func.type === 'hostFunctionTypeCreateContractV2') {
    // A new wallet: the known code, one passkey as its only signer, nothing else.
    const { executable, constructorArgs } = func.createContractV2;
    const [signers, policies] = constructorArgs.map((arg) => scValToNative(arg));
    return (
      executable.type === 'contractExecutableWasm' &&
      Buffer.from(executable.wasmHash.toBytes()).toString('hex') === accountCode &&
      signers?.length === 1 &&
      signers[0][0] === 'External' &&
      signers[0][1] === passkeyChecker &&
      signers[0][2].length < 1200 &&
      Object.keys(policies ?? {}).length === 0
    );
  }
  return false;
}

/** Slows down anyone hammering the service. Each server keeps its own count. */
const recent = new Map<string, number[]>();
function tooMany(who: string): boolean {
  const now = Date.now();
  const times = (recent.get(who) ?? []).filter((at) => now - at < 60_000);
  recent.set(who, [...times, now]);
  if (recent.size > 5000) recent.clear();
  return times.length >= 30;
}

const seed = process.env.SPONSOR_SEED;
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

const reply = (status: number, body: object) => Response.json(body, { status });
const refuse = (status: number, error: string) => reply(status, { success: false, error });

/** The app calls this when it opens, so the first real request finds the service awake. */
export const GET = () => new Response('ok');

export async function POST(request: Request): Promise<Response> {
  if (!seed || seed.length < 32) return refuse(500, 'SPONSOR_SEED is not set.');
  const from = request.headers.get('origin');
  if (from && new URL(from).host !== request.headers.get('host')) return refuse(403, 'Only Veetag can use this.');
  if (tooMany(request.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local')) return refuse(429, 'Too many tries. Wait a minute.');
  let func: xdr.HostFunction;
  let auth: xdr.SorobanAuthorizationEntry[];
  try {
    const text = await request.text();
    if (text.length > 40_000) return refuse(413, 'That request is too big.');
    const body = JSON.parse(text);
    func = xdr.HostFunction.fromXdr(body.func, 'base64');
    if (body.auth.length > 4) return refuse(400, 'That request could not be read.');
    auth = body.auth.map((entry: string) => xdr.SorobanAuthorizationEntry.fromXdr(entry, 'base64'));
  } catch {
    return refuse(400, 'That request could not be read.');
  }
  let fine = false;
  try {
    fine = allows(func);
  } catch {
    // Anything malformed is refused below.
  }
  if (!fine) return refuse(403, 'Veetag only pays for its own actions.');
  // Never let a caller borrow the sponsor's own signature.
  if (auth.some((entry) => entry.credentials.type === 'sorobanCredentialsSourceAccount'))
    return refuse(403, 'Every action needs its own signature.');

  const draft = (from: Account) =>
    new TransactionBuilder(from, { fee: TIP, networkPassphrase }).addOperation(Operation.invokeHostFunction({ func, auth })).setTimeout(60).build();
  const first = Math.floor(Math.random() * LANES);
  // Trying it out doesn't need the lane's place in line, so both questions go out together.
  let account: Promise<Account> | undefined = open(lane(first));
  account.catch(() => {});
  let check: rpc.Api.SimulateTransactionResponse;
  try {
    // `enforce` tries it with exactly the signatures it came with. Without it Stellar
    // would say what is missing, and this service could end up signing for itself.
    check = await server.simulateTransaction(draft(new Account(lane(first).publicKey(), '0')), undefined, 'enforce');
  } catch (error) {
    console.error(error);
    return refuse(503, 'Stellar is busy. Try again.');
  }
  if (rpc.Api.isSimulationError(check)) return refuse(422, check.error);
  for (let attempt = 0; attempt < 4; attempt++) {
    const key = lane((first + attempt) % LANES);
    try {
      const tx = rpc.assembleTransaction(draft(await (account ?? open(key))), check).build();
      if (BigInt(tx.fee) > MAX_FEE) return refuse(422, 'That action costs too much to send.');
      tx.sign(key);
      const sent = await server.sendTransaction(tx);
      // The phone watches Stellar for the result itself, so it never has to take our word for it.
      if (sent.status === 'PENDING' || sent.status === 'DUPLICATE') return reply(200, { success: true, hash: sent.hash });
      // Another request took this lane's turn. Use the next lane.
    } catch (error) {
      console.error(error);
    }
    account = undefined;
  }
  return refuse(503, 'Stellar is busy. Try again.');
}
