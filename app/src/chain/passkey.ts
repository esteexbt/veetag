// The passkey: a fingerprint, face or screen lock that only this person has. This is
// the only file that asks for one, and the only one that keeps what comes back.
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { xdr } from '@stellar/stellar-sdk';
import { fromHex, toBytes, toHex, toText } from '../bytes.ts';
import { type Keys, keysFrom } from './keys.ts';
import { bytesFrom } from './seal.ts';

type Making = Parameters<typeof startRegistration>[0]['optionsJSON'];
type Asking = Parameters<typeof startAuthentication>[0]['optionsJSON'];

// A passkey can also give back a secret that is the same on every phone the person
// signs in on. It locks the names of their things.
const secretAsk = { prf: { eval: { first: new TextEncoder().encode('veetag names') } } };
type SecretAnswer = { prf?: { results?: { first?: BufferSource } } };

const CREDENTIAL = 'veetag.credential';
/** How many were made on this phone, so a second one doesn't look the same as the first. */
const MADE = 'veetag.made';
const nameSlot = (credential: string) => `veetag.names.${credential}`;
const keySlot = (credential: string) => `veetag.key.${credential}`;

const save = (slot: string, bytes: Uint8Array) => localStorage.setItem(slot, toText(bytes));
const saved = (slot: string) => {
  const text = localStorage.getItem(slot);
  return text ? toBytes(text) : undefined;
};

/** The passkey in use on this phone. */
export const current = () => localStorage.getItem(CREDENTIAL);
export const setCurrent = (credential: string) => localStorage.setItem(CREDENTIAL, credential);

/** Told the moment a passkey answers, before anything slow starts. */
let onAnswer: ((credential: string) => void) | undefined;
export const nextAnswer = () =>
  new Promise<string>((done) => {
    onAnswer = done;
  });

function heard(answer: { id: string; clientExtensionResults: object }) {
  const secret = (answer.clientExtensionResults as SecretAnswer).prf?.results?.first;
  if (secret) {
    const bytes = ArrayBuffer.isView(secret)
      ? new Uint8Array(secret.buffer, secret.byteOffset, secret.byteLength)
      : new Uint8Array(secret);
    save(nameSlot(answer.id), bytes);
  }
  onAnswer?.(answer.id);
  onAnswer = undefined;
}

/** Make a new passkey. */
export async function make(options: Making) {
  // The kit puts the date and time in the name. People only need to know what it opens.
  const count = Number(localStorage.getItem(MADE) ?? 0) + 1;
  const plain = options.user.name.split(' — ')[0];
  const name = count > 1 ? `${plain} ${count}` : plain;
  const answer = await startRegistration({
    optionsJSON: {
      ...options,
      user: { ...options.user, name, displayName: name },
      extensions: { ...options.extensions, ...secretAsk } as object,
    },
  });
  localStorage.setItem(MADE, String(count));
  const { publicKey } = answer.response;
  if (publicKey) keepKey(answer.id, new Uint8Array([...toBytes(publicKey).slice(-65), ...toBytes(answer.id)]));
  heard(answer);
  return answer;
}

/** Ask for a passkey the person already has. */
export async function use(options: Asking) {
  const answer = await startAuthentication({
    optionsJSON: { ...options, extensions: { ...options.extensions, ...secretAsk } as object },
  });
  heard(answer);
  return answer;
}

/** Ask for this one passkey, and no other. */
const useThis = (credential: string, challenge: Uint8Array) =>
  use({
    challenge: toText(challenge),
    rpId: location.hostname,
    userVerification: 'required',
    allowCredentials: [{ id: credential, type: 'public-key' }],
  });

/** One fingerprint over one digest, in the shape the wallet's checker reads. */
export async function press(credential: string, digest: Uint8Array): Promise<Uint8Array> {
  const { authenticatorData, clientDataJSON, signature } = (await useThis(credential, digest)).response;
  const part = (name: string, value: Uint8Array) =>
    new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(name), val: xdr.ScVal.scvBytes(value) });
  return xdr.ScVal.scvMap([
    part('authenticator_data', toBytes(authenticatorData)),
    part('client_data', toBytes(clientDataJSON)),
    part('signature', bare(toBytes(signature))),
  ]).toXdr();
}

/**
 * Passkeys wrap their signature in extra bytes. Stellar wants the two bare numbers,
 * the second in its smaller form.
 */
export function bare(wrapped: Uint8Array): Uint8Array {
  const order = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n; // Of the P-256 curve.
  const number = (from: number, length: number) => BigInt(`0x${toHex(wrapped.slice(from, from + length))}`);
  const second = 4 + wrapped[3];
  const r = number(4, wrapped[3]);
  const s = number(second + 2, wrapped[second + 1]);
  return fromHex([r, s > order / 2n ? order - s : s].map((value) => value.toString(16).padStart(64, '0')).join(''));
}

/** The passkey's public half, as its wallet knows it. */
export const keepKey = (credential: string, key: Uint8Array) => save(keySlot(credential), key);
export const keptKey = (credential: string) => saved(keySlot(credential));

/**
 * The secret that locks this person's names. Asks for a fingerprint if it isn't here
 * yet. `make` is for someone with no tags: if their passkey can't give a secret, one is
 * made for this phone only.
 */
export async function namesSecret(make: boolean): Promise<Uint8Array | undefined> {
  const credential = current();
  if (!credential) return undefined;
  const slot = nameSlot(credential);
  if (!saved(slot) && make) {
    await useThis(credential, crypto.getRandomValues(new Uint8Array(32)));
    if (!saved(slot)) {
      save(slot, crypto.getRandomValues(new Uint8Array(32)));
      localStorage.setItem(`${slot}.only-here`, '1');
    }
  }
  return saved(slot);
}

/**
 * The secret behind this person's keys for one chat. It can't touch money, so the phone
 * uses it without asking. It follows from their passkey, so their other phones have it
 * too. If the passkey can't share a secret, this phone makes one and keeps it.
 */
async function chatSecret(about: string): Promise<Uint8Array> {
  const slot = `veetag.chat.${current()}.${about}`;
  const kept = saved(slot);
  if (kept) return kept;
  const names = await namesSecret(false);
  if (names) return bytesFrom(names, `chat ${about}`);
  const made = crypto.getRandomValues(new Uint8Array(32));
  save(slot, made);
  return made;
}

export const chatKeys = async (id: string): Promise<Keys> => keysFrom(await chatSecret(id));

/** Forget who is signed in. A key that only exists here stays, or their names could never be opened again. */
export function forget() {
  const credential = current();
  if (!credential) return;
  const slot = nameSlot(credential);
  if (!localStorage.getItem(`${slot}.only-here`)) localStorage.removeItem(slot);
  localStorage.removeItem(CREDENTIAL);
}
