// Handing a notification to the service that delivers it: Google's, Apple's, Mozilla's or Microsoft's.
import { createECDH, createHash, createPrivateKey, type KeyObject, sign } from 'node:crypto';
import { seed } from './_guard.ts';

const SITE = 'https://myveetag.vercel.app';
const HOUR = 60 * 60;

/** The key push services know us by. `open` is the half they may see. */
export function identity(): { open: string; key: KeyObject } {
  const half = createECDH('prime256v1');
  half.setPrivateKey(createHash('sha256').update(`${seed}:ring`).digest());
  const open = half.getPublicKey();
  const part = (from: number) => open.subarray(from, from + 32).toString('base64url');
  const jwk = { kty: 'EC', crv: 'P-256', d: half.getPrivateKey().toString('base64url'), x: part(1), y: part(33) };
  return { open: open.toString('base64url'), key: createPrivateKey({ format: 'jwk', key: jwk }) };
}

/** Our signature. Every browser that takes our notifications has the open half, so it can check. */
export const signed = (words: string) =>
  sign('sha256', Buffer.from(words), { key: identity().key, dsaEncoding: 'ieee-p1363' }).toString('base64url');

/** Only the push services browsers really use. Anything else could be a trick to make this server call it. */
const services =
  /^(fcm\.googleapis\.com|[\w-]+\.push\.services\.mozilla\.com|[\w-]+\.push\.apple\.com|[\w.-]+\.notify\.windows\.com)$/;
export const isService = ({ protocol, port, username, hostname }: URL) =>
  protocol === 'https:' && !port && !username && services.test(hostname);

export type Letter = { to: URL; body: Uint8Array };
/** Signed the way push services ask for (VAPID, RFC 8292). */
export function post({ to, body }: Letter): Promise<Response> {
  const { open } = identity();
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const until = Math.floor(Date.now() / 1000) + 12 * HOUR;
  const words = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: to.origin, exp: until, sub: SITE })}`;
  const proof = signed(words);
  return fetch(to, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      authorization: `vapid t=${words}.${proof}, k=${open}`,
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      ttl: String(3 * 24 * HOUR), // How long to keep trying while the phone is off.
      urgency: 'high',
    },
    body: new Uint8Array(body),
  });
}
