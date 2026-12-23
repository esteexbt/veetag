// Encryption. Names and messages go on a public network, so they are locked in
// the browser first.
import { x25519 } from '@noble/curves/ed25519.js';

const text = new TextEncoder();

export async function keyFrom(secret: Uint8Array, use: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', secret as BufferSource, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: text.encode(`veetag ${use}`) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** 32 bytes that follow from a secret, for making another key. */
export async function bytesFrom(secret: Uint8Array, use: string): Promise<Uint8Array> {
  const base = await crypto.subtle.importKey('raw', secret as BufferSource, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: text.encode(`veetag ${use}`) },
      base,
      256,
    ),
  );
}

/**
 * A tag's secret, from the short code a picture has room for. Slow on purpose, so
 * trying every code would take longer than anyone has. Changing it would break every
 * picture already printed.
 */
export async function secretOf(code: Uint8Array): Promise<Uint8Array> {
  const base = await crypto.subtle.importKey('raw', code as BufferSource, 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: text.encode('veetag picture'), iterations: 200_000 },
      base,
      256,
    ),
  );
}

/** The half of a sealing key that everyone may see. */
export const openHalf = (secret: Uint8Array) => x25519.getPublicKey(secret);

/**
 * The key for one chat. Each phone works it out from its own secret and the other
 * side's public half, and both get the same answer. Nobody else can: not Veetag, not
 * Stellar, and not someone who has scanned the sticker. X25519, then HKDF-SHA-256,
 * then AES-256-GCM. `about` names the chat, so no two chats share a key.
 */
export const chatLock = (mine: Uint8Array, theirs: Uint8Array, about: string) =>
  keyFrom(x25519.getSharedSecret(mine, theirs), `chat ${about}`);

/** Fill a message up to the next 64 letters, so its length gives little away. */
export const pad = (message: string) => message + '\0'.repeat(63 - ((text.encode(message).length + 63) % 64));
export const unpad = (message: string) => message.replace(/\0+$/, '');

export async function seal(key: CryptoKey, value: string): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, text.encode(value));
  return new Uint8Array([...iv, ...new Uint8Array(body)]);
}

/** The text, or undefined when this key didn't lock it. */
export async function unseal(key: CryptoKey, sealed: Uint8Array): Promise<string | undefined> {
  try {
    const body = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: sealed.slice(0, 12) as BufferSource },
      key,
      sealed.slice(12) as BufferSource,
    );
    return new TextDecoder().decode(body);
  } catch {
    return undefined;
  }
}
