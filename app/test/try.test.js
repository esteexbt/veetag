// The practice owner spends money of our own, so it must only ever act on its own bags.
import assert from 'node:assert/strict';
import test from 'node:test';

process.env.SPONSOR_SEED = 'a test secret that is long enough to use';
const { isWaiting, POST } = await import('../api/try.ts');

const post = async (body, headers = {}) => {
  const request = new Request('https://veetag.test/api/try', {
    method: 'POST',
    headers: { host: 'veetag.test', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return (await POST(request)).status;
};

test('it only does what the page asks for', async () => {
  for (const body of ['', 'null', '{}', { step: 'empty' }, { step: 'pay' }, { step: 'pay', secret: 'short' }])
    assert.equal(await post(body), 400);
});

test("another site can't use it", async () => {
  assert.equal(await post({ step: 'lose' }, { origin: 'https://elsewhere.test' }), 403);
});

test('one address can only ask so often', async () => {
  const from = { 'x-forwarded-for': '203.0.113.9' };
  const answers = [];
  for (let i = 0; i < 21; i++) answers.push(await post('{}', from));
  assert.deepEqual([answers[0], answers[19], answers[20]], [400, 400, 429]);
});

test('a bag is only given out while it is lost and nobody has it', () => {
  const lost = { reward: 100_000_000n, claimEnds: 0 };
  assert.equal(isWaiting(undefined, 50), false);
  assert.equal(isWaiting(lost, 50), true);
  assert.equal(isWaiting({ ...lost, reward: 0n }, 50), false); // Paid, so it is home.
  assert.equal(isWaiting({ ...lost, finder: 'G', claimEnds: 90 }, 50), false); // Someone is on their way.
  assert.equal(isWaiting({ ...lost, finder: 'G', claimEnds: 40 }, 50), true); // They never came.
});
