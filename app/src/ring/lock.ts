// Locks a notification for one device, the way every push service expects (RFC 8291).
// It happens on the sender's phone, so our server and Google or Apple only carry it.

/** One device's address, as its browser gives it. */
export type Device = { url: string; key: string; auth: string };

const text = new TextEncoder();
const raw = (value: string) => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0));
const LENGTH = 700; // Every notification is this long, so its size says nothing.

async function stretch(salt: Uint8Array, secret: Uint8Array, use: Uint8Array, length: number): Promise<Uint8Array> {
  const base = await crypto.subtle.importKey('raw', secret as BufferSource, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: use as BufferSource }, base, length * 8));
}

export async function lockFor(device: Device, news: object): Promise<Uint8Array> {
  const curve = { name: 'ECDH', namedCurve: 'P-256' };
  const theirs = raw(device.key);
  const pair = await crypto.subtle.generateKey(curve, true, ['deriveBits']);
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, curve, false, []) }, pair.privateKey, 256));
  const secret = await stretch(raw(device.auth), shared, new Uint8Array([...text.encode('WebPush: info\0'), ...theirs, ...ours]), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', await stretch(salt, secret, text.encode('Content-Encoding: aes128gcm\0'), 16) as BufferSource, 'AES-GCM', false, ['encrypt']);
  const iv = await stretch(salt, secret, text.encode('Content-Encoding: nonce\0'), 12);
  const words = text.encode(JSON.stringify(news));
  const plain = new Uint8Array(Math.max(LENGTH, words.length + 1));
  plain.set(words);
  plain[words.length] = 2; // Where the words end and the padding starts.
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, plain));
  // Salt, record size, our half of the key, then the locked words.
  return new Uint8Array([...salt, 0, 0, 16, 0, ours.length, ...ours, ...body]);
}
