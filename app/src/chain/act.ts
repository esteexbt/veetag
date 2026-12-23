// Doing things on Stellar: with a fingerprint for anything that matters, or with a chat
// key for messages. The app writes out exactly what is signed, here on the phone. No
// server suggests it, so none can slip anything in.
import { Address, xdr } from '@stellar/stellar-sdk';
import { createExternalSigner, signAuthEntryWithSigners } from 'smart-account-kit';
import { refusal } from '../errors.ts';
import { type Doing, join, nothingWaiting } from './line.ts';
import { call, network, type Step, server } from './network.ts';
import { press } from './passkey.ts';
import { CHECKER, signer } from './wallet.ts';

type KitBytes = Buffer; // The kit asks for Node's bytes by name. Any bytes will do.

/**
 * Do something as the signed-in person: one fingerprint, no fee. Comes back the moment
 * they have signed. `also` lists every other call this one makes with their money.
 */
export async function act(step: Step, also: Step[] = []): Promise<Doing> {
  const { credential, address, key } = await signer();
  // With nothing on its way, ask Stellar if this would work while the finger goes down.
  // Otherwise the answer would be out of date, and the fee service asks again anyway.
  const first = nothingWaiting();
  const trial = first ? call(step).then((tx) => void tx.simulationData) : undefined;
  trial?.catch(() => {});
  const hand = {
    signer: createExternalSigner(CHECKER, key as KitBytes),
    signAuthDigest: (digest: Uint8Array) => press(credential, digest) as Promise<KitBytes>,
  };
  const signed = await signAuthEntryWithSigners(permission(address, step, also), [hand], {
    networkPassphrase: network.networkPassphrase,
    authDigestScheme: 'preimage-v1', // The one this wallet's code uses.
    contextRuleIds: [0, ...also.map(() => 0)], // Rule 0 is the wallet's own: this passkey may sign.
    expiration: await soon(),
  });
  await trial?.catch((error) => {
    throw refusal(step[1], error);
  });
  return join(async () => bodyOf(step, [signed.toXdr('base64')]), step[1], first ? 1 : 5);
}

/**
 * Do something another key has signed, so nobody is asked for a fingerprint. Only
 * messages and notification addresses work this way. `write` runs when it is this one's
 * turn to go.
 */
export const carry = (contractId: string, method: string, write: () => Promise<xdr.ScVal[]>): Doing =>
  join(async () => bodyOf([contractId, method, await write()], []), method, 5);

const bodyOf = (step: Step, auth: string[]) =>
  JSON.stringify({ func: xdr.HostFunction.hostFunctionTypeInvokeContract(invoke(step)).toXdr('base64'), auth });

const invoke = ([contractId, method, args]: Step) =>
  new xdr.InvokeContractArgs({
    contractAddress: Address.fromString(contractId).toScAddress(),
    functionName: method,
    args,
  });

/** What the signature allows, and nothing else. */
function permission(me: string, step: Step, also: Step[]): xdr.SorobanAuthorizationEntry {
  const allow = (what: Step, inside: xdr.SorobanAuthorizedInvocation[]) =>
    new xdr.SorobanAuthorizedInvocation({
      function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(invoke(what)),
      subInvocations: inside,
    });
  return new xdr.SorobanAuthorizationEntry({
    rootInvocation: allow(
      step,
      also.map((what) => allow(what, [])),
    ),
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

/** About ten minutes from now, counted the way Stellar counts: one ledger every five seconds. */
let clock: { at: number; ledger: number } | undefined;
async function soon(): Promise<number> {
  if (!clock || Date.now() - clock.at > 600_000)
    clock = { ledger: (await server.getLatestLedger()).sequence, at: Date.now() };
  return clock.ledger + Math.ceil((Date.now() - clock.at) / 5000) + 120;
}
