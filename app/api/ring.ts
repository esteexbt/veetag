// Carries a notification from one phone to another. It arrives already locked for the
// phone it's going to, so this only signs for the postage. It keeps nothing.
import { createECDH, createHash, createPrivateKey, sign } from 'node:crypto';

const seed = process.env.SPONSOR_SEED;
/** The key push services know us by. It follows from the one secret this app already has. */
function identity() {
  const half = createECDH('prime256v1');
  half.setPrivateKey(createHash('sha256').update(`${seed}:ring`).digest());
  const open = half.getPublicKey();
  const part = (from: number) => open.subarray(from, from + 32).toString('base64url');
  const key = createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: half.getPrivateKey().toString('base64url'), x: part(1), y: part(33) } });
  return { open: open.toString('base64url'), key };
}

/** Only the push services browsers really use. Anything else could be a trick to make this server call it. */
const services = /^(fcm\.googleapis\.com|[\w-]+\.push\.services\.mozilla\.com|[\w-]+\.push\.apple\.com|[\w.-]+\.notify\.windows\.com)$/;

const recent = new Map<string, number[]>();
function tooMany(who: string, most: number): boolean {
  const now = Date.now();
  const times = (recent.get(who) ?? []).filter((at) => now - at < 60_000);
  recent.set(who, [...times, now]);
  if (recent.size > 5000) recent.clear();
  return times.length >= most;
}
const reply = (status: number, body: object) => Response.json(body, { status });

/** The half of our key a browser needs before it will hand out an address. */
export const GET = () => (seed && seed.length >= 32 ? reply(200, { key: identity().open }) : reply(500, { error: 'SPONSOR_SEED is not set.' }));

export async function POST(request: Request): Promise<Response> {
  if (!seed || seed.length < 32) return reply(500, { error: 'SPONSOR_SEED is not set.' });
  const from = request.headers.get('origin');
  const host = request.headers.get('host');
  if (from && new URL(from).host !== host) return reply(403, { error: 'Only Veetag can use this.' });
  let to: URL;
  let body: Buffer;
  try {
    const words = await request.text();
    if (words.length > 8_000) return reply(413, { error: 'That is too big.' });
    const sent = JSON.parse(words);
    to = new URL(sent.to);
    body = Buffer.from(sent.body, 'base64url');
  } catch {
    return reply(400, { error: 'That could not be read.' });
  }
  if (to.protocol !== 'https:' || to.port || to.username || !services.test(to.hostname) || body.length < 100 || body.length > 4096) return reply(400, { error: 'That is not a notification.' });
  if (tooMany(request.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local', 60) || tooMany(to.href, 20)) return reply(429, { error: 'Too many. Wait a minute.' });
  const { open, key } = identity();
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const words = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: to.origin, exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60, sub: 'https://myveetag.vercel.app' })}`;
  const proof = sign('sha256', Buffer.from(words), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  try {
    const answer = await fetch(to, {
      method: 'POST',
      redirect: 'manual',
      headers: { authorization: `vapid t=${words}.${proof}, k=${open}`, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String(3 * 24 * 60 * 60), urgency: 'high' },
      body: new Uint8Array(body),
    });
    if (!answer.ok && answer.status !== 404 && answer.status !== 410) console.error(to.hostname, answer.status, (await answer.text()).slice(0, 300));
    return reply(200, { rang: answer.ok });
  } catch (error) {
    console.error(error);
    return reply(503, { error: 'That service is not answering.' });
  }
}
