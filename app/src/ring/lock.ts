// Locks a notification for one device, the way every push service expects (RFC 8291).
// It happens on the sender's phone, so our server and Google or Apple only carry it.
import { toBytes } from '../bytes.ts';

/** One device's address, as its browser gives it. */
export type Device = { url: string; key: string; auth: string };

const LENGTH = 1400; // Every notification is this long, so its size says nothing.
const RECORD = 4096; // The longest a push service has to take.
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
const text = new TextEncoder();
const joined = (...parts: Uint8Array[]) => new Uint8Array(parts.flatMap((part) => [...part]));

/** `length` bytes that follow from a secret (HKDF). `use` keeps keys for different jobs apart. */
async function stretch(salt: Uint8Array, secret: Uint8Array, use: Uint8Array, length: number): Promise<Uint8Array> {
  const base = await crypto.subtle.importKey('raw', secret as BufferSource, 'HKDF', false, ['deriveBits']);
  const how = { name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: use as BufferSource };
  return new Uint8Array(await crypto.subtle.deriveBits(how, base, length * 8));
}

/** A secret only we and this device can work out, and the half of our key it needs to do that. */
async function agree(theirs: Uint8Array) {
  const pair = await crypto.subtle.generateKey(CURVE, true, ['deriveBits']);
  const device = await crypto.subtle.importKey('raw', theirs as BufferSource, CURVE, false, []);
  return {
    ours: new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)),
    shared: new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: device }, pair.privateKey, 256)),
  };
}

export async function lockFor(device: Device, news: object): Promise<Uint8Array> {
  const theirs = toBytes(device.key);
  const { ours, shared } = await agree(theirs);
  const about = joined(text.encode('WebPush: info\0'), theirs, ours);
  const secret = await stretch(toBytes(device.auth), shared, about, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await stretch(salt, secret, text.encode('Content-Encoding: aes128gcm\0'), 16);
  const iv = await stretch(salt, secret, text.encode('Content-Encoding: nonce\0'), 12);

  const words = text.encode(JSON.stringify(news));
  const plain = new Uint8Array(Math.max(LENGTH, words.length + 1));
  plain.set(words);
  plain[words.length] = 2; // Where the words end and the padding starts.
  const lock = await crypto.subtle.importKey('raw', key as BufferSource, 'AES-GCM', false, ['encrypt']);
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, lock, plain);

  const head = new Uint8Array(5); // How long a record may be, then how long our half of the key is.
  new DataView(head.buffer).setUint32(0, RECORD);
  head[4] = ours.length;
  return joined(salt, head, ours, new Uint8Array(body));
}
