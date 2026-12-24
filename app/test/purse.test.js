// A notification about money must be impossible to fake: that is what someone standing in
// front of a finder would try.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Address, Keypair, nativeToScVal, xdr } from '@stellar/stellar-sdk';

process.env.SPONSOR_SEED = 'a test secret that is long enough to use';
const { POST } = await import('../api/purse.ts');
const { identity, signed } = await import('../api/_push.ts');
const { paidWords, purseWords } = await import('../src/ring/purse.ts');
const { paymentsIn } = await import('../src/chain/history.ts');
const { default: live } = await import('../src/chain/testnet.json', { with: { type: 'json' } });

const url = 'https://fcm.googleapis.com/fcm/send/abc';
const phone = { endpoint: url, options: { applicationServerKey: Buffer.from(identity().open, 'base64url') } };

/** The words the real service worker would show on this phone. */
const worker = new Function('self', 'registration', `${readFileSync('public/sw.js', 'utf8')}; return moneyWords;`);
const wordsOn = (subscription) =>
  worker({ addEventListener() {} }, { pushManager: { getSubscription: async () => subscription } });

const paid = { kind: 'reward', amount: '$10.00', hash: 'a'.repeat(64) };
const real = { ...paid, proof: signed(paidWords(paid, url)) };

test('a real payment shows its amount', async () => {
  assert.equal((await wordsOn(phone)(real))[0], 'You got a $10.00 reward');
});

test('a fake one never does', async () => {
  const fakes = [
    { ...real, amount: '$500.00' },
    { ...real, kind: 'money' },
    { ...real, hash: 'b'.repeat(64) },
    { ...real, proof: 'A'.repeat(86) },
  ];
  for (const fake of fakes) assert.doesNotMatch((await wordsOn(phone)(fake)).join(' '), /\$/);
  assert.doesNotMatch((await wordsOn({ ...phone, endpoint: `${url}d` })(real)).join(' '), /\$/); // Meant for another phone.
});

const transfer = (from, to, amount = 5n) => event(live.token, ['transfer', from, to], nativeToScVal(amount));
const event = (contract, [name, ...rest], data = xdr.ScVal.scvVoid()) => {
  const topics = [
    xdr.ScVal.scvSymbol(name),
    ...rest.map((one) => nativeToScVal(one, one.length === 56 && { type: 'address' })),
  ];
  const contractId = Address.fromString(contract).toScAddress().contractId;
  const body = xdr.ContractEventBody.v0(new xdr.ContractEventV0({ topics, data }));
  return new xdr.ContractEvent({ ext: xdr.ExtensionPoint.v0(), contractId, type: 'contract', body });
};

test('only money from someone else is news', () => {
  const [ada, bola] = [Keypair.random().publicKey(), Keypair.random().publicKey()];
  const tag = Buffer.alloc(32, 1);
  assert.deepEqual(paymentsIn([transfer(ada, bola)]), [{ kind: 'money', to: bola, amount: 5n }]);
  assert.deepEqual(paymentsIn([transfer(live.veetag, bola), event(live.veetag, ['paid', tag])]), [
    { kind: 'reward', to: bola, amount: 5n },
  ]);
  assert.deepEqual(paymentsIn([transfer(live.veetag, ada), event(live.veetag, ['taken_back', tag])]), []); // Her own.
  assert.deepEqual(paymentsIn([transfer(ada, live.veetag), event(live.veetag, ['reward_added', tag])]), []);
  assert.deepEqual(paymentsIn([event(live.veetag, ['transfer', ada, bola], nativeToScVal(5n))]), []); // Not our dollars.
});

const ask = async (body) =>
  (await POST(new Request('http://localhost/api/purse', { method: 'POST', body: JSON.stringify(body) }))).status;

test('it refuses what it cannot check', async () => {
  const proof = 'A'.repeat(86);
  const words = (change) => JSON.stringify({ me: live.veetag, id: 'A'.repeat(43), at: Date.now(), ...change });
  assert.equal(await ask({}), 400);
  assert.equal(await ask({ step: 'tell', hash: 'nonsense' }), 400);
  assert.equal(await ask({ step: 'hang', words: words(), proof: 'short' }), 400);
  assert.equal(await ask({ step: 'hang', words: words({ at: 0 }), proof }), 409);
  const device = { url: 'https://evil.com/x', key: 'A'.repeat(87), auth: 'A'.repeat(22) };
  assert.equal(await ask({ step: 'hang', words: words({ device }), proof }), 400);
  assert.notDeepEqual(purseWords('a'), purseWords('b'));
});
