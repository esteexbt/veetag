// A notification must open on the phone it was locked for, and the server that carries
// it must only ever call real push services.
import assert from 'node:assert/strict';
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } from 'node:crypto';
import test from 'node:test';
import { lockFor } from '../src/ring/lock.ts';

process.env.SPONSOR_SEED = 'only for this test, 0123456789abcdef';
const { GET, POST } = await import('../api/ring.ts');

const phone = createECDH('prime256v1');
phone.generateKeys();
const auth = randomBytes(16);
const device = {
  url: 'https://fcm.googleapis.com/fcm/send/abc',
  key: phone.getPublicKey().toString('base64url'),
  auth: auth.toString('base64url'),
};

/** What a browser does with it, written out from RFC 8291 and 8188. */
function open(body, half = phone) {
  const [salt, sender] = [body.subarray(0, 16), body.subarray(21, 86)];
  const secret = hkdfSync(
    'sha256',
    half.computeSecret(sender),
    auth,
    Buffer.concat([Buffer.from('WebPush: info\0'), half.getPublicKey(), sender]),
    32,
  );
  const part = (use, length) =>
    Buffer.from(hkdfSync('sha256', Buffer.from(secret), salt, `Content-Encoding: ${use}\0`, length));
  const lock = createDecipheriv('aes-128-gcm', part('aes128gcm', 16), part('nonce', 12));
  lock.setAuthTag(body.subarray(-16));
  const plain = Buffer.concat([lock.update(body.subarray(86, -16)), lock.final()]);
  return JSON.parse(plain.subarray(0, plain.lastIndexOf(2)).toString());
}

const news = { kind: 'note', id: 'a', claim: 1, text: "I'm at the shop by the bridge 🌉" };

test('it opens on the phone it was locked for, and no other', async () => {
  const body = Buffer.from(await lockFor(device, news));
  assert.deepEqual(open(body), news);
  const other = createECDH('prime256v1');
  other.generateKeys();
  assert.throws(() => open(body, other));
});

test('every notification is the same size', async () => {
  const sizes = await Promise.all(
    ['', 'ok', 'x'.repeat(220)].map(async (text) => (await lockFor(device, { ...news, text })).length),
  );
  assert.equal(new Set(sizes).size, 1);
});

const ask = async (to, body) =>
  POST(
    new Request('http://localhost/api/ring', {
      method: 'POST',
      body: JSON.stringify({ to, body: Buffer.from(body).toString('base64url') }),
    }),
  );

test('the server signs for the push service and passes it on unchanged', async () => {
  const { key } = await GET().json();
  const body = await lockFor(device, news);
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (to, how) => {
    calls.push([to, how]);
    return new Response('', { status: 201 });
  };
  const answer = await ask(device.url, body).finally(() => {
    globalThis.fetch = real;
  });
  assert.deepEqual(await answer.json(), { rang: true });
  const [to, { headers, body: carried }] = calls[0];
  assert.equal(String(to), device.url);
  assert.deepEqual(open(Buffer.from(carried)), news);
  const [, token, k] = /^vapid t=(\S+), k=(\S+)$/.exec(headers.authorization);
  assert.equal(k, key);
  const [head, claims, proof] = token.split('.');
  const raw = Buffer.from(key, 'base64url');
  const pub = createPublicKey({
    format: 'jwk',
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: raw.subarray(1, 33).toString('base64url'),
      y: raw.subarray(33).toString('base64url'),
    },
  });
  assert.ok(
    verify(
      'sha256',
      Buffer.from(`${head}.${claims}`),
      { key: pub, dsaEncoding: 'ieee-p1363' },
      Buffer.from(proof, 'base64url'),
    ),
  );
  assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).aud, 'https://fcm.googleapis.com');
});

test('it only calls real push services', async () => {
  const body = await lockFor(device, news);
  for (const to of [
    'http://fcm.googleapis.com/x',
    'https://evil.com/x',
    'https://fcm.googleapis.com.evil.com/x',
    'https://evil.com/fcm.googleapis.com',
    'https://fcm.googleapis.com:8080/x',
    'https://a@fcm.googleapis.com/x',
    'http://169.254.169.254/',
    'nonsense',
  ])
    assert.equal((await ask(to, body)).status, 400, to);
  assert.equal((await ask(device.url, new Uint8Array(5))).status, 400);
});
