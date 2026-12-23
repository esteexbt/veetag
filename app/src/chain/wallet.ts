// Sign-in. A person's wallet is a contract on Stellar that only their phone's
// fingerprint, face or screen lock can sign for. There is no password or seed phrase.
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { Address, contract, rpc, type xdr } from '@stellar/stellar-sdk';
import { IndexedDBStorage, SmartAccountKit } from 'smart-account-kit';

export const network = {
  rpcUrl: 'https://soroban-testnet.stellar.org',
  networkPassphrase: 'Test SDF Network ; September 2015',
};
export const server = new rpc.Server(network.rpcUrl);

// The passkey can also give back a secret that is the same on every phone the
// person signs in on. It locks the names of their things.
const secretAsk = { prf: { eval: { first: new TextEncoder().encode('veetag names') } } };
const SECRET = 'veetag.names';

function keepSecret(answer: { clientExtensionResults: object }) {
  const found = (answer.clientExtensionResults as { prf?: { results?: { first?: BufferSource } } }).prf?.results?.first;
  if (!found) return;
  const bytes = ArrayBuffer.isView(found) ? new Uint8Array(found.buffer) : new Uint8Array(found);
  localStorage.setItem(SECRET, btoa(String.fromCharCode(...bytes)));
}

export const kit = new SmartAccountKit({
  ...network,
  accountWasmHash: 'c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1',
  webauthnVerifierAddress: 'CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F',
  relayerUrl: `${location.origin}/api/send`,
  rpName: 'Veetag',
  storage: new IndexedDBStorage(),
  sessionExpiryMs: 365 * 24 * 60 * 60 * 1000,
  webAuthn: {
    async startRegistration({ optionsJSON }) {
      const answer = await startRegistration({
        optionsJSON: { ...optionsJSON, extensions: { ...optionsJSON.extensions, ...secretAsk } as object },
      });
      keepSecret(answer);
      return answer;
    },
    async startAuthentication({ optionsJSON }) {
      const answer = await startAuthentication({
        optionsJSON: { ...optionsJSON, extensions: { ...optionsJSON.extensions, ...secretAsk } as object },
      });
      keepSecret(answer);
      return answer;
    },
  },
});

/** Whoever is signed in on this phone, if anyone. */
export async function whoIsHere(): Promise<string | undefined> {
  return (await kit.connectWallet())?.contractId;
}

export async function signUp(name: string): Promise<string> {
  const made = await kit.createWallet('Veetag', name, {
    autoSubmit: true,
    authenticatorSelection: { residentKey: 'required' },
  });
  if (!made.submitResult?.success) throw made.submitResult?.error ?? new Error('The account was not created.');
  return made.contractId;
}

export async function signIn(): Promise<string> {
  const found = await kit.connectWallet({ fresh: true });
  if (!found) throw new Error('No account was found.');
  return found.contractId;
}

/** The secret that locks this person's names. Asks for a fingerprint if it isn't here yet. */
export async function namesSecret(): Promise<Uint8Array> {
  if (!localStorage.getItem(SECRET)) await kit.authenticatePasskey();
  if (!localStorage.getItem(SECRET)) {
    // This phone's passkeys can't give a secret, so names stay on this phone.
    localStorage.setItem(SECRET, btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))));
  }
  return Uint8Array.from(atob(localStorage.getItem(SECRET)!), (letter) => letter.charCodeAt(0));
}

const plain = { ...network, server, publicKey: undefined };

function call(contractId: string, method: string, args: xdr.ScVal[]) {
  return contract.AssembledTransaction.build<xdr.ScVal>({ ...plain, contractId, method, args, parseResultXdr: (value) => value });
}

/** Ask a contract something. Free, and needs no signature. */
export async function ask(contractId: string, method: string, args: xdr.ScVal[]): Promise<xdr.ScVal> {
  return (await call(contractId, method, args)).result;
}

/** How many calls one signature covers. Locking a reward also moves the money. */
const calls = (step: xdr.SorobanAuthorizedInvocation): number =>
  step.subInvocations.reduce((sum, inner) => sum + calls(inner), 1);

/** Do something as the signed-in person: one fingerprint, no fee. Gives back the transaction. */
export async function act(contractId: string, method: string, args: xdr.ScVal[]): Promise<string> {
  const done = await kit.signAndSubmit(await call(contractId, method, args), {
    // Rule 0 is the wallet's own: this passkey may sign. Each call names its rule.
    resolveContextRuleIds: async (entry) => Array(calls(entry.rootInvocation)).fill(0),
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
