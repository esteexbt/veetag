// Carries a notification from one phone to another. It arrives already locked for the
// phone it's going to, so this only signs for the postage. It keeps nothing.
import { createECDH, createHash, createPrivateKey, type KeyObject, sign } from 'node:crypto';
import { addressOf, fromVeetag, hasSeed, limiter, NO_SEED, seed } from './_guard.ts';

const SITE = 'https://myveetag.vercel.app';
const HOUR = 60 * 60;

/** The key push services know us by. `open` is the half they may see. */
function identity(): { open: string; key: KeyObject } {
  const half = createECDH('prime256v1');
  half.setPrivateKey(createHash('sha256').update(`${seed}:ring`).digest());
  const open = half.getPublicKey();
  const part = (from: number) => open.subarray(from, from + 32).toString('base64url');
  const jwk = { kty: 'EC', crv: 'P-256', d: half.getPrivateKey().toString('base64url'), x: part(1), y: part(33) };
  return { open: open.toString('base64url'), key: createPrivateKey({ format: 'jwk', key: jwk }) };
}

/** Only the push services browsers really use. Anything else could be a trick to make this server call it. */
const services =
  /^(fcm\.googleapis\.com|[\w-]+\.push\.services\.mozilla\.com|[\w-]+\.push\.apple\.com|[\w.-]+\.notify\.windows\.com)$/;
const isService = ({ protocol, port, username, hostname }: URL) =>
  protocol === 'https:' && !port && !username && services.test(hostname);

const senderIsBusy = limiter(60);
const phoneIsBusy = limiter(20);

const refuse = (status: number, error: string) => Response.json({ error }, { status });

/** The half of our key a browser needs before it will hand out an address. */
export const GET = () => (hasSeed ? Response.json({ key: identity().open }) : refuse(500, NO_SEED));

export async function POST(request: Request): Promise<Response> {
  if (!hasSeed) return refuse(500, NO_SEED);
  if (!fromVeetag(request)) return refuse(403, 'Only Veetag can use this.');
  const words = await request.text();
  if (words.length > 8_000) return refuse(413, 'That is too big.');
  const letter = readLetter(words);
  if (!letter) return refuse(400, 'That is not a notification.');
  if (senderIsBusy(addressOf(request)) || phoneIsBusy(letter.to.href)) return refuse(429, 'Too many. Wait a minute.');
  try {
    const answer = await post(letter);
    const isGone = answer.status === 404 || answer.status === 410; // They turned notifications off.
    if (!answer.ok && !isGone) console.error(letter.to.hostname, answer.status, (await answer.text()).slice(0, 300));
    return Response.json({ rang: answer.ok });
  } catch (error) {
    console.error(error);
    return refuse(503, 'That service is not answering.');
  }
}

type Letter = { to: URL; body: Buffer };
function readLetter(words: string): Letter | undefined {
  try {
    const sent = JSON.parse(words) as { to: string; body: string };
    const to = new URL(sent.to);
    const body = Buffer.from(sent.body, 'base64url');
    return isService(to) && body.length >= 100 && body.length <= 4096 ? { to, body } : undefined;
  } catch {
    return undefined;
  }
}

/** Signed the way push services ask for (VAPID, RFC 8292). */
function post({ to, body }: Letter): Promise<Response> {
  const { open, key } = identity();
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const until = Math.floor(Date.now() / 1000) + 12 * HOUR;
  const words = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: to.origin, exp: until, sub: SITE })}`;
  const proof = sign('sha256', Buffer.from(words), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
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
