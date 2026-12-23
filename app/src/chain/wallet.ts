// Sign-in. A person's wallet is a contract on Stellar that only their passkey can sign
// for. There is no password or seed phrase, and the passkey itself never leaves the phone.
import {
  Address,
  hash,
  type OperationRecord,
  StrKey,
  scValToNative,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk';
import { IndexedDBStorage, SmartAccountKit } from 'smart-account-kit';
import { fromHex, sameBytes, toBytes, toText } from '../bytes.ts';
import { walletFirst } from './line.ts';
import { ask, askAgain, network, server } from './network.ts';
import { current, forget, keepKey, keptKey, make, nextAnswer, setCurrent, use } from './passkey.ts';

const HISTORY = 'https://horizon-testnet.stellar.org';
const ACCOUNT_CODE = 'c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1';
/** The contract that checks a passkey's signature. */
export const CHECKER = 'CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F';

const kit = new SmartAccountKit({
  ...network,
  accountWasmHash: ACCOUNT_CODE,
  webauthnVerifierAddress: CHECKER,
  relayerUrl: `${location.origin}/api/send`,
  rpName: 'Veetag',
  storage: new IndexedDBStorage(),
  sessionExpiryMs: 365 * 24 * 60 * 60 * 1000,
  webAuthn: {
    startRegistration: ({ optionsJSON }) => make(optionsJSON),
    startAuthentication: ({ optionsJSON }) => use(optionsJSON),
  },
});

// Look often: every second saved here is one nobody waits.
const poll = kit.rpc.pollTransaction.bind(kit.rpc);
kit.rpc.pollTransaction = (sent, options) =>
  poll(sent, { sleepStrategy: () => 400, ...options, attempts: Math.max(60, options?.attempts ?? 0) });
askAgain(kit.rpc);

// Signing in on a new device needs the record of how the wallet was made. The kit
// asks an outside service for it. We read it from Stellar instead. This is only a
// pointer: the kit still checks the record, the wallet's code and the passkey itself.
kit.indexer!.lookupWalletCandidates = async (hex: string) => {
  const credential = toText(fromHex(hex)); // The kit writes it one way here and another everywhere else.
  const contractId = addressFor(credential);
  const { lastModifiedLedgerSeq: ledger } = await server.getContractData(
    contractId,
    xdr.ScVal.scvLedgerKeyContractInstance(),
  );
  let page: string | undefined = `${HISTORY}/ledgers/${ledger}/transactions?limit=200`;
  let creationTransactionHash = '';
  while (page && !creationTransactionHash) {
    const body: {
      _embedded: { records: { hash: string; envelope_xdr: string }[] };
      _links: { next: { href: string } };
    } = await (await fetch(page)).json();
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
      ? [
          {
            contractId,
            birthWasmHash: ACCOUNT_CODE,
            creationTransactionHash,
            creationLedger: ledger!,
            derivedAddress: true,
            collision: false,
          },
        ]
      : [],
  } as never;

  function makesWallet(envelope: string): boolean {
    const tx = TransactionBuilder.fromXdr(envelope, network.networkPassphrase);
    const { operations } = 'innerTransaction' in tx ? tx.innerTransaction : tx;
    return (operations as OperationRecord[]).some((step) => {
      if (step.type !== 'invokeHostFunction' || step.func.type !== 'hostFunctionTypeCreateContractV2') return false;
      const from = step.func.createContractV2.contractIdPreimage;
      return (
        from.type === 'contractIdPreimageFromAddress' && sameBytes(from.fromAddress.salt.toBytes(), saltFor(credential))
      );
    });
  }
};

/** Making the wallet, or checking it. */
let ready: Promise<unknown> = Promise.resolve();
/** A new wallet can sign before Stellar has made it. It is theirs and nobody else's. */
let making = false;

/**
 * Starts something that needs a fingerprint. Comes back as soon as the person has given
 * it, with `done` for when the rest has finished.
 */
async function sooner<T>(work: () => Promise<T>): Promise<{ credential: string; done: Promise<T> }> {
  const answered = nextAnswer();
  const done = work();
  ready = done.catch(() => {});
  const credential = await Promise.race([answered, done.then(() => kit.credentialId!)]);
  return { credential, done };
}
export type Started = { address: string; done: Promise<unknown> };

export async function signUp(name: string): Promise<Started> {
  const { credential, done } = await sooner(async () => {
    const { submitResult } = await kit.createWallet('Veetag', name, {
      autoSubmit: true,
      authenticatorSelection: { residentKey: 'required' },
    });
    if (!submitResult?.success) throw submitResult?.error ?? new Error('The account was not created.');
  });
  setCurrent(credential);
  making = true;
  walletFirst(
    done.finally(() => {
      making = false;
    }),
  );
  return { address: addressFor(credential), done }; // The address follows from the passkey, so it is known already.
}

export async function signIn(): Promise<Started> {
  const none = () => new Error('No account was found.');
  const { credential, done } = await sooner(async () => {
    if (!(await kit.connectWallet({ fresh: true }))) throw none();
  });
  done.catch(() => {});
  const address = addressFor(credential);
  // One quick look that this account exists. The full check goes on behind the page,
  // and nothing can be signed until it has passed.
  await server.getContractData(address, xdr.ScVal.scvLedgerKeyContractInstance()).catch(() => {
    throw none();
  });
  setCurrent(credential);
  return { address, done };
}

/** Whoever is signed in on this phone, if anyone. Their wallet is checked before it can sign. */
export async function whoIsHere(): Promise<string | undefined> {
  await ready;
  return kit.contractId ?? (await kit.connectWallet())?.contractId;
}

/** Forget this person on this phone. Their wallet and tags stay on Stellar. */
export async function signOut(): Promise<void> {
  await kit.disconnect();
  forget();
}

/** Who is about to sign, and the passkey they'll sign with. */
export async function signer(): Promise<{ credential: string; address: string; key: Uint8Array }> {
  if (!making) await whoIsHere();
  const credential = making ? current() : kit.credentialId;
  if (!credential) throw new Error('WalletNotConnected');
  const address = addressFor(credential);
  return { credential, address, key: keptKey(credential) ?? (await readKey(credential, address)) };
}

/** A phone that didn't make this passkey reads its public half from the wallet. */
async function readKey(credential: string, address: string): Promise<Uint8Array> {
  const rule: { signers: unknown[][] } = scValToNative(await ask(address, 'get_context_rule', [xdr.ScVal.scvU32(0)]));
  const mine = rule.signers.find(([, , key]) => key instanceof Uint8Array && toText(key.slice(65)) === credential);
  if (!mine) throw new Error('No account was found.');
  const key = mine[2] as Uint8Array;
  keepKey(credential, key);
  return key;
}

/** Where the wallet for a passkey lives. It follows from the passkey alone. */
const saltFor = (credential: string) => hash(toBytes(credential));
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
