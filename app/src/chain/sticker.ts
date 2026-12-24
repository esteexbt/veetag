// What a sticker opens: its tag on Stellar, and proof of having it in front of you.
// The app and our server both use this.
import { Keypair, scValToNative, type xdr } from '@stellar/stellar-sdk';
import { sameBytes, toBytes, toText } from '../bytes.ts';
import { ask } from './network.ts';
import live from './testnet.json' with { type: 'json' };
import { bytes, message, person, symbol } from './values.ts';

export type State = {
  owner: string;
  reward: bigint;
  finder?: string;
  claimEnds: number;
  closing: boolean;
  returns: number;
  claims: number;
  /** Not really lost. Our own server owns it, so people can try being a finder. */
  practice?: boolean;
};
/** The locked parts, which pages have no use for. `ownerSeal` is the owner's half of the key for every chat, and `ownerSign` names their bell. */
type Locked = { label: Uint8Array; ownerSeal: Uint8Array; ownerSign: Uint8Array };

/** What a practice tag has where others have a locked name. */
export const PRACTICE = new TextEncoder().encode('practice');

const keyOf = (secret: string) => Keypair.fromRawEd25519Seed(toBytes(secret));
/** A tag's name on Stellar. Anyone may see it, and it opens nothing. */
export const nameOf = (secret: string) => toText(keyOf(secret).rawPublicKey());
export const idOf = (secret: string) => bytes(keyOf(secret).rawPublicKey());

/** Shows that whoever is doing this has the tag itself in front of them. */
export const prove = (secret: string, action: string, who: string) =>
  bytes(keyOf(secret).sign(message(symbol(action), person(live.veetag), person(who))));

export async function read(id: xdr.ScVal): Promise<(State & Locked) | undefined> {
  const tag = scValToNative(await ask(live.veetag, 'get', [id]));
  return tag ? stateIn(tag) : undefined;
}

/** A tag the way the contract keeps it, in our words. */
// biome-ignore lint/suspicious/noExplicitAny: it comes from Stellar as plain values.
export function stateIn(tag: any): State & Locked {
  return {
    owner: tag.owner,
    label: tag.label,
    reward: tag.reward,
    finder: tag.finder ?? undefined,
    claimEnds: Number(tag.claim_ends),
    closing: tag.closing,
    returns: tag.returns,
    claims: tag.claims,
    ownerSeal: tag.keys.seal,
    ownerSign: tag.keys.sign,
    practice: sameBytes(tag.label, PRACTICE),
  };
}

export const look = (secret: string) => read(idOf(secret));
