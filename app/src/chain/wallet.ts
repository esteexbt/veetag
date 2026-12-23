// Sign-in. A person's wallet is a contract on Stellar that only their phone's
// fingerprint, face or screen lock can sign for. There is no password or seed phrase,
// and the passkey itself never leaves the phone.
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { Address, contract, hash, type OperationRecord, rpc, StrKey, TransactionBuilder, xdr } from '@stellar/stellar-sdk';
import { IndexedDBStorage, SmartAccountKit } from 'smart-account-kit';

export const network = {
  rpcUrl: 'https://soroban-testnet.stellar.org',
  networkPassphrase: 'Test SDF Network ; September 2015',
};
const HISTORY = 'https://horizon-testnet.stellar.org';
const ACCOUNT_CODE = 'c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1';
export const server = new rpc.Server(network.rpcUrl);

// The passkey can also give back a secret that is the same on every phone the
// person signs in on. It locks the names of their things.
const secretAsk = { prf: { eval: { first: new TextEncoder().encode('veetag names') } } };
const slot = (credential: string) => `veetag.names.${credential}`;
const keep = (credential: string, bytes: Uint8Array) =>
  localStorage.setItem(slot(credential), btoa(String.fromCharCode(...bytes)));

/** Told the moment a passkey answers, before the slow part starts. */
let onAnswer: ((credential: string) => void) | undefined;
/** The passkey in use on this phone. */
const CREDENTIAL = 'veetag.credential';
/** How many were made on this phone, so a second one doesn't look the same as the first. */
const MADE = 'veetag.made';

function keepSecret(answer: { id: string; clientExtensionResults: object }) {
  const found = (answer.clientExtensionResults as { prf?: { results?: { first?: BufferSource } } }).prf?.results?.first;
  if (found) keep(answer.id, ArrayBuffer.isView(found) ? new Uint8Array(found.buffer) : new Uint8Array(found));
}

export const kit = new SmartAccountKit({
  ...network,
  accountWasmHash: ACCOUNT_CODE,
  webauthnVerifierAddress: 'CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F',
  relayerUrl: `${location.origin}/api/send`,
  rpName: 'Veetag',
  storage: new IndexedDBStorage(),
  sessionExpiryMs: 365 * 24 * 60 * 60 * 1000,
  webAuthn: {
    async startRegistration({ optionsJSON }) {
      // The kit puts the date and time in the name. People only need to know what it opens.
      const count = Number(localStorage.getItem(MADE) ?? 0) + 1;
      const name = count > 1 ? `${optionsJSON.user.name.split(' — ')[0]} ${count}` : optionsJSON.user.name.split(' — ')[0];
      const answer = await startRegistration({
        optionsJSON: { ...optionsJSON, user: { ...optionsJSON.user, name, displayName: name }, extensions: { ...optionsJSON.extensions, ...secretAsk } as object },
      });
      localStorage.setItem(MADE, String(count));
      keepSecret(answer);
      onAnswer?.(answer.id);
      return answer;
    },
    async startAuthentication({ optionsJSON }) {
      const answer = await startAuthentication({
        optionsJSON: { ...optionsJSON, extensions: { ...optionsJSON.extensions, ...secretAsk } as object },
      });
      keepSecret(answer);
      onAnswer?.(answer.id);
      return answer;
    },
  },
});

// Look often: every second saved here is one nobody waits.
const poll = kit.rpc.pollTransaction.bind(kit.rpc);
kit.rpc.pollTransaction = (hash, options) => poll(hash, { attempts: 60, sleepStrategy: () => 400, ...options, ...(options?.attempts === 10 && { attempts: 60 }) });

// Stellar's public server sometimes drops a question. Asking again is safe, because
// none of these change anything.
for (const talk of [server, kit.rpc] as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>[]) {
  for (const name of ['pollTransaction', 'simulateTransaction', 'getLatestLedger', 'getLedgerEntries']) {
    const once = talk[name].bind(talk);
    talk[name] = async (...args) => {
      for (let wait = 500; ; wait *= 2) {
        try {
          return await once(...args);
        } catch (error) {
          if (wait > 2000) throw error;
          await new Promise((next) => setTimeout(next, wait));
        }
      }
    };
  }
}

// Signing in on a new device needs the record of how the wallet was made. The kit
// asks an outside service for it. We read it from Stellar instead. This is only a
// pointer: the kit still checks the record, the wallet's code and the passkey itself.
kit.indexer!.lookupWalletCandidates = async (credential: string) => {
  const contractId = addressFor(credential);
  const { lastModifiedLedgerSeq: ledger } = await server.getContractData(contractId, xdr.ScVal.scvLedgerKeyContractInstance());
  let page: string | undefined = `${HISTORY}/ledgers/${ledger}/transactions?limit=200`;
  let creationTransactionHash = '';
  while (page && !creationTransactionHash) {
    const body: { _embedded: { records: { hash: string; envelope_xdr: string }[] }; _links: { next: { href: string } } } =
      await (await fetch(page)).json();
    const { records } = body._embedded;
    creationTransactionHash = records.find(({ envelope_xdr }) => makesWallet(envelope_xdr))?.hash ?? '';
    page = records.length === 200 ? body._links.next.href : undefined;
  }
  const { sequence } = await server.getLatestLedger();
  return {
    schema: 2 as const,
    complete: true,
    indexedThroughLedger: sequence,
    candidates: creationTransactionHash
      ? [{ contractId, birthWasmHash: ACCOUNT_CODE, creationTransactionHash, creationLedger: ledger!, derivedAddress: true, collision: false }]
      : [],
  } as never;

  function makesWallet(envelope: string): boolean {
    const tx = TransactionBuilder.fromXdr(envelope, network.networkPassphrase);
    const { operations } = 'innerTransaction' in tx ? tx.innerTransaction : tx;
    return (operations as OperationRecord[]).some((step) => {
      if (step.type !== 'invokeHostFunction' || step.func.type !== 'hostFunctionTypeCreateContractV2') return false;
      const from = step.func.createContractV2.contractIdPreimage;
      return from.type === 'contractIdPreimageFromAddress' && sameBytes(from.fromAddress.salt.toBytes(), saltFor(credential));
    });
  }
};

/** Whoever is signed in on this phone, if anyone. */
export async function whoIsHere(): Promise<string | undefined> {
  await ready;
  return kit.contractId ?? (await kit.connectWallet())?.contractId;
}

/** Work that must finish before the next signature: making the wallet, or the last action. */
let ready: Promise<unknown> = Promise.resolve();

/**
 * Starts something that needs a fingerprint. Comes back as soon as the person has
 * given it, with `done` for when the rest has finished.
 */
async function sooner<T>(work: () => Promise<T>): Promise<{ credential: string; done: Promise<T> }> {
  const answered = new Promise<string>((resolve) => { onAnswer = resolve; });
  const done = work();
  ready = done.catch(() => {});
  const credential = await Promise.race([answered, done.then(() => kit.credentialId!)]);
  onAnswer = undefined;
  return { credential, done };
}
export type Started = { address: string; done: Promise<unknown> };

export async function signUp(name: string): Promise<Started> {
  const { credential, done } = await sooner(async () => {
    const made = await kit.createWallet('Veetag', name, {
      autoSubmit: true,
      authenticatorSelection: { residentKey: 'required' },
    });
    if (!made.submitResult?.success) throw made.submitResult?.error ?? new Error('The account was not created.');
  });
  localStorage.setItem(CREDENTIAL, credential);
  return { address: addressFor(toHex(credential)), done }; // The address follows from the passkey, so it is known already.
}

export async function signIn(): Promise<Started> {
  const { credential, done } = await sooner(async () => {
    if (!(await kit.connectWallet({ fresh: true }))) throw new Error('No account was found.');
  });
  done.catch(() => {});
  const address = addressFor(toHex(credential));
  // One quick look that this account exists. The full check goes on behind the page,
  // and nothing can be signed until it has passed.
  await server.getContractData(address, xdr.ScVal.scvLedgerKeyContractInstance()).catch(() => { throw new Error('No account was found.'); });
  localStorage.setItem(CREDENTIAL, credential);
  return { address, done };
}

/** Forget this person on this phone. Their wallet and tags stay on Stellar. */
export async function signOut(): Promise<void> {
  const credential = kit.credentialId;
  await kit.disconnect();
  // A key that only exists here must stay, or their names could never be opened again.
  if (credential && !localStorage.getItem(`${slot(credential)}.only-here`)) localStorage.removeItem(slot(credential));
  for (const key of ['veetag.names', 'veetag.claims', CREDENTIAL]) localStorage.removeItem(key);
}

/**
 * The secret that locks this person's names. Asks for a fingerprint if it isn't
 * here yet. `make` is for someone with no tags: if their passkey can't give a
 * secret, one is made for this phone only.
 */
export async function namesSecret(make: boolean): Promise<Uint8Array | undefined> {
  if (!localStorage.getItem(CREDENTIAL)) {
    await whoIsHere();
    if (!kit.credentialId) return undefined;
    localStorage.setItem(CREDENTIAL, kit.credentialId);
  }
  const credential = localStorage.getItem(CREDENTIAL)!;
  const old = localStorage.getItem('veetag.names'); // From before secrets were kept per account.
  if (old && !localStorage.getItem(slot(credential))) localStorage.setItem(slot(credential), old);
  localStorage.removeItem('veetag.names');
  if (!localStorage.getItem(slot(credential)) && make) {
    const challenge = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
    const answer = await startAuthentication({
      optionsJSON: {
        challenge: challenge.replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''),
        rpId: location.hostname,
        userVerification: 'required',
        allowCredentials: [{ id: credential, type: 'public-key' }], // This account's passkey, not any other.
        extensions: secretAsk as object,
      },
    });
    keepSecret(answer);
    if (!localStorage.getItem(slot(credential))) {
      keep(credential, crypto.getRandomValues(new Uint8Array(32)));
      localStorage.setItem(`${slot(credential)}.only-here`, '1');
    }
  }
  const kept = localStorage.getItem(slot(credential));
  return kept ? Uint8Array.from(atob(kept), (letter) => letter.charCodeAt(0)) : undefined;
}

const hex = (value: string) => Uint8Array.from(value.match(/../g)!, (pair) => parseInt(pair, 16));
const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, i) => byte === b[i]);

const toHex = (credential: string) =>
  [...atob(credential.replaceAll('-', '+').replaceAll('_', '/'))].map((letter) => letter.charCodeAt(0).toString(16).padStart(2, '0')).join('');

/** Where the wallet for a passkey lives. It follows from the passkey alone. */
const saltFor = (credential: string) => hash(hex(credential));
function addressFor(credential: string): string {
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(
    new xdr.HashIdPreimageContractId({
      networkId: hash(new TextEncoder().encode(network.networkPassphrase)),
      contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
        new xdr.ContractIdPreimageFromAddress({
          address: Address.fromString(kit.deployerPublicKey).toScAddress(),
          salt: saltFor(credential),
        }),
      ),
    }),
  );
  return StrKey.encodeContract(hash(preimage.toXdr()));
}

function call(contractId: string, method: string, args: xdr.ScVal[]) {
  return contract.AssembledTransaction.build<xdr.ScVal>({ ...network, server, contractId, method, args, parseResultXdr: (value) => value });
}

/** Ask a contract something. Free, and needs no signature. */
export async function ask(contractId: string, method: string, args: xdr.ScVal[]): Promise<xdr.ScVal> {
  return (await call(contractId, method, args)).result;
}

export type Step = [contractId: string, method: string, args: xdr.ScVal[]];

/** What one signature would allow, written out so it can be compared. */
function spell(step: xdr.SorobanAuthorizedInvocation): string[] {
  const { function: what, subInvocations } = step;
  if (what.type !== 'sorobanAuthorizedFunctionTypeContractFn') return ['something else'];
  const { contractAddress, functionName, args } = what.contractFn;
  return [write([Address.fromScAddress(contractAddress).toString(), functionName.toString(), args]), ...subInvocations.flatMap(spell)];
}
const write = ([contractId, method, args]: Step) => [contractId, method, ...args.map((arg) => arg.toXdr('base64'))].join(' ');

/**
 * Do something as the signed-in person: one fingerprint, no fee. Comes back once
 * they have signed. `also` lists every other call this one makes with their money.
 * A server suggests what to sign, so it is checked first: if it asks for one
 * thing more than the button said, nothing is signed.
 */
export async function act(contractId: string, method: string, args: xdr.ScVal[], also: Step[] = []): Promise<Doing> {
  await whoIsHere();
  if (!kit.contractId) throw new Error('WalletNotConnected');
  const { done } = await sooner(() => perform(contractId, method, args, also));
  return { done };
}
/** Signed, and on its way. */
export type Doing = { done: Promise<unknown> };

async function perform(contractId: string, method: string, args: xdr.ScVal[], also: Step[]): Promise<string> {
  const expected = [write([contractId, method, args]), ...also.map(write)].join('\n');
  const done = await kit.signAndSubmit(await call(contractId, method, args), {
    resolveContextRuleIds: async (entry) => {
      const asked = spell(entry.rootInvocation);
      if (asked.join('\n') !== expected) throw new Error('Unexpected request. Nothing was signed.');
      return asked.map(() => 0); // Rule 0 is the wallet's own: this passkey may sign.
    },
  });
  if (done.success) return done.hash;
  // A slow network isn't a failure. Keep waiting before telling anyone it went wrong.
  if (done.hash && /timed out/i.test(done.error.message)) {
    const late = await server.pollTransaction(done.hash, { attempts: 45 });
    if (late.status === 'SUCCESS') return done.hash;
  }
  throw done.error;
}

export const person = (address: string) => Address.fromString(address).toScVal();
