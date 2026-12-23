// Sign-in. A person's wallet is a contract on Stellar that only their phone's
// fingerprint, face or screen lock can sign for. There is no password or seed phrase,
// and the passkey itself never leaves the phone.
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { Address, contract, hash, type OperationRecord, rpc, scValToNative, StrKey, TransactionBuilder, xdr } from '@stellar/stellar-sdk';
import { bytesFrom } from './seal';
import { createExternalSigner, IndexedDBStorage, signAuthEntryWithSigners, SmartAccountKit } from 'smart-account-kit';

export const network = {
  rpcUrl: 'https://soroban-testnet.stellar.org',
  networkPassphrase: 'Test SDF Network ; September 2015',
};
const HISTORY = 'https://horizon-testnet.stellar.org';
const ACCOUNT_CODE = 'c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1';
const VERIFIER = 'CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F';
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
  webauthnVerifierAddress: VERIFIER,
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
      const { publicKey } = answer.response;
      if (publicKey) keepKey(answer.id, [...fromText(publicKey).slice(-65), ...fromText(answer.id)]);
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

/** Whoever is signed in on this phone, if anyone. Their wallet is checked before it can sign. */
export async function whoIsHere(): Promise<string | undefined> {
  soon().catch(() => {}); // So the first signature doesn't have to ask.
  await ready;
  return kit.contractId ?? (await kit.connectWallet())?.contractId;
}

/** Making the wallet, or checking it. */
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
  making = true; // It is ours and nobody else's, so it can sign before Stellar has made it.
  queue(done).finally(() => { making = false; }).catch(() => {});
  made = last;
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

/**
 * The secret behind this person's keys for one chat. It can't touch money, so the phone
 * uses it without asking. It follows from their passkey, so their other phones have it
 * too. If the passkey can't share a secret, this phone makes one and keeps it.
 */
export async function chatSecret(about: string): Promise<Uint8Array> {
  const names = await namesSecret(false);
  const slot = `veetag.chat.${localStorage.getItem(CREDENTIAL)}.${about}`;
  const kept = localStorage.getItem(slot);
  if (kept) return fromText(kept);
  if (names) return bytesFrom(names, `chat ${about}`);
  const made = crypto.getRandomValues(new Uint8Array(32));
  localStorage.setItem(slot, toText(made));
  return made;
}

const fromText = (value: string) => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0));
const toText = (value: Uint8Array) => btoa(String.fromCharCode(...value)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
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

/** Signed, and on its way. `sent` is when Stellar has taken it, `done` is when it is final. */
export type Doing = { sent: Promise<unknown>; done: Promise<unknown> };

let making = false;
/** Everything signed goes out in the order it was signed, so nobody waits for the last thing to finish. */
let last: Promise<unknown> = Promise.resolve();
let made: Promise<unknown> = last; // The wallet itself. Nothing can go out before it.
/** These don't depend on anything but the wallet, so they needn't wait their turn. */
const alone = ['register', 'collect'];
let waiting = 0;
function queue<T>(work: Promise<T>): Promise<T> {
  waiting++;
  const over = work.then(() => {}, () => {}).then(() => { waiting--; });
  last = Promise.all([last, over]);
  return work;
}

/**
 * Do something as the signed-in person: one fingerprint, no fee. Comes back the
 * moment they have signed. `also` lists every other call this one makes with their
 * money. The app writes out exactly what is signed, here on the phone. No server
 * suggests it, so none can slip anything in.
 */
export async function act(contractId: string, method: string, args: xdr.ScVal[], also: Step[] = []): Promise<Doing> {
  if (!making) await whoIsHere();
  const credential = making ? localStorage.getItem(CREDENTIAL) : kit.credentialId;
  if (!credential) throw new Error('WalletNotConnected');
  const me = addressFor(toHex(credential));
  // With nothing on its way, ask Stellar if this would work while the finger goes down.
  // Otherwise the answer would be out of date, and the fee service asks again anyway.
  const first = !waiting;
  const trial = first ? call(contractId, method, args).then((tx) => void tx.simulationData) : undefined;
  trial?.catch(() => {});
  const signer = { signer: createExternalSigner(VERIFIER, await keyOf(credential, me) as Bytes), signAuthDigest: (digest: Uint8Array) => press(credential, digest) as Promise<Bytes> };
  const signed = await signAuthEntryWithSigners(permission(me, [contractId, method, args], also), [signer], {
    networkPassphrase: network.networkPassphrase,
    authDigestScheme: 'preimage-v1', // The one ACCOUNT_CODE uses.
    contextRuleIds: [0, ...also.map(() => 0)], // Rule 0 is the wallet's own: this passkey may sign.
    expiration: await soon(),
  });
  await trial;
  const body = JSON.stringify({
    func: xdr.HostFunction.hostFunctionTypeInvokeContract(invoke([contractId, method, args])).toXdr('base64'),
    auth: [signed.toXdr('base64')],
  });
  const sent = (alone.includes(method) ? made : last).then(() => deliver(body, first ? 1 : 5));
  const done = queue(sent.then(confirm));
  sent.catch(() => {});
  return { sent, done };
}

/**
 * Do something another key has signed, so nobody is asked for a fingerprint. Only
 * messages work this way. `write` runs when it is this one's turn to go.
 */
export function carry(write: () => Promise<Step>): Doing {
  const sent = last.then(write).then((step) =>
    deliver(JSON.stringify({ func: xdr.HostFunction.hostFunctionTypeInvokeContract(invoke(step)).toXdr('base64'), auth: [] }), 5));
  const done = queue(sent.then(confirm));
  sent.catch(() => {});
  return { sent, done };
}

type Bytes = Parameters<typeof createExternalSigner>[1]; // The kit's name for plain bytes.
const invoke = ([contractId, method, args]: Step) =>
  new xdr.InvokeContractArgs({ contractAddress: Address.fromString(contractId).toScAddress(), functionName: method, args });

/** What the signature allows, and nothing else. */
function permission(me: string, step: Step, also: Step[]): xdr.SorobanAuthorizationEntry {
  const allow = (what: Step, inside: xdr.SorobanAuthorizedInvocation[]) =>
    new xdr.SorobanAuthorizedInvocation({ function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(invoke(what)), subInvocations: inside });
  return new xdr.SorobanAuthorizationEntry({
    rootInvocation: allow(step, also.map((what) => allow(what, []))),
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(
      new xdr.SorobanAddressCredentials({
        address: Address.fromString(me).toScAddress(),
        nonce: new DataView(crypto.getRandomValues(new Uint8Array(8)).buffer).getBigInt64(0), // Works once.
        signatureExpirationLedger: 0, // Set as it is signed.
        signature: xdr.ScVal.scvVoid(),
      }),
    ),
  });
}

/** One fingerprint over one digest, in the shape the wallet's checker reads. */
async function press(credential: string, digest: Uint8Array): Promise<Uint8Array> {
  const answer = await startAuthentication({
    optionsJSON: {
      challenge: toText(digest),
      rpId: location.hostname,
      userVerification: 'required',
      allowCredentials: [{ id: credential, type: 'public-key' }],
      extensions: secretAsk as object,
    },
  });
  keepSecret(answer);
  const { authenticatorData, clientDataJSON, signature } = answer.response;
  const part = (name: string, value: Uint8Array) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(name), val: xdr.ScVal.scvBytes(value) });
  return xdr.ScVal.scvMap([
    part('authenticator_data', fromText(authenticatorData)),
    part('client_data', fromText(clientDataJSON)),
    part('signature', plain(fromText(signature))),
  ]).toXdr();
}

/** Passkeys wrap their signature in extra bytes. Stellar wants the two bare numbers, the second in its smaller form. */
function plain(wrapped: Uint8Array): Uint8Array {
  const size = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
  const at = 4 + wrapped[3];
  const number = (from: number, length: number) => BigInt(`0x${[...wrapped.slice(from, from + length)].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`);
  const r = number(4, wrapped[3]);
  const s = number(at + 2, wrapped[at + 1]);
  return hex([r, s > size / 2n ? size - s : s].map((value) => value.toString(16).padStart(64, '0')).join(''));
}

/** The passkey's public half, as its wallet knows it. */
const keySlot = (credential: string) => `veetag.key.${credential}`;
const keepKey = (credential: string, bytes: Iterable<number>) => localStorage.setItem(keySlot(credential), btoa(String.fromCharCode(...bytes)));
async function keyOf(credential: string, me: string): Promise<Uint8Array> {
  if (!localStorage.getItem(keySlot(credential))) {
    const rule = scValToNative(await ask(me, 'get_context_rule', [xdr.ScVal.scvU32(0)]));
    const mine = (rule.signers as unknown[][]).find(([, , key]) => key instanceof Uint8Array && toText(key.slice(65)) === credential);
    if (!mine) throw new Error('No account was found.');
    keepKey(credential, mine[2] as Uint8Array);
  }
  return Uint8Array.from(atob(localStorage.getItem(keySlot(credential))!), (letter) => letter.charCodeAt(0));
}

/** About ten minutes from now, counted the way Stellar counts: one ledger every five seconds. */
let clock: { at: number; ledger: number } | undefined;
async function soon(): Promise<number> {
  if (!clock || Date.now() - clock.at > 600_000) clock = { ledger: (await server.getLatestLedger()).sequence, at: Date.now() };
  return clock.ledger + Math.ceil((Date.now() - clock.at) / 5000) + 120;
}

/** Hand it to the fee service. Right after another action, part of Stellar may not have seen that one yet, so ask again. */
async function deliver(body: string, tries: number): Promise<string> {
  for (;;) {
    const answer = await fetch('/api/send', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    const { success, hash, error } = await answer.json();
    if (success) return hash;
    if (answer.status !== 422 || --tries <= 0) throw new Error(error);
    await new Promise((next) => setTimeout(next, 700));
  }
}

async function confirm(hash: string): Promise<void> {
  const { status } = await server.pollTransaction(hash, { attempts: 200, sleepStrategy: () => 300 });
  if (status !== 'SUCCESS') throw new Error('Stellar turned that down.');
}

export const person = (address: string) => Address.fromString(address).toScVal();
