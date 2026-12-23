// Encryption. Names and messages go on a public network, so they are locked in
// the browser first.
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
