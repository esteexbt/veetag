// The fee service holds money for fees, so what it refuses matters more than what it sends.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Address, nativeToScVal, xdr } from '@stellar/stellar-sdk';
import live from '../src/chain/testnet.json' with { type: 'json' };

process.env.SPONSOR_SEED = 'a test secret that is long enough to use';
const { POST } = await import('../api/send.ts');

const call = (contract, method) =>
  xdr.HostFunction.hostFunctionTypeInvokeContract(
    new xdr.InvokeContractArgs({
      contractAddress: Address.fromString(contract).toScAddress(),
      functionName: method,
      args: [nativeToScVal(1, { type: 'u32' })],
    }),
  ).toXdr('base64');
const post = async (body, headers = {}) => {
  const request = new Request('https://veetag.test/api/send', {
    method: 'POST',
    headers: { host: 'veetag.test', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  const answer = await POST(request);
  return { status: answer.status, ...(await answer.json()) };
};

test("it won't pay for anyone else's contract", async () => {
  const other = 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM';
  assert.equal((await post({ func: call(other, 'pay'), auth: [] })).status, 403);
});

test("it won't pay for actions the app doesn't have", async () => {
  assert.equal((await post({ func: call(live.token, 'mint'), auth: [] })).status, 403);
  assert.equal((await post({ func: call(live.veetag, 'upgrade'), auth: [] })).status, 403);
});

test("another site can't use it", async () => {
  const sent = await post({ func: call(live.veetag, 'pay'), auth: [] }, { origin: 'https://elsewhere.test' });
  assert.equal(sent.status, 403);
});

test("nobody can borrow the service's own signature", async () => {
  const entry = new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
    rootInvocation: new xdr.SorobanAuthorizedInvocation({
      function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
        xdr.HostFunction.fromXdr(call(live.token, 'transfer'), 'base64').invokeContract,
      ),
      subInvocations: [],
    }),
  });
  const sent = await post({ func: call(live.token, 'transfer'), auth: [entry.toXdr('base64')] });
  assert.equal(sent.status, 403);
  assert.match(sent.error, /own signature/);
});

test('rubbish is turned away', async () => {
  for (const body of ['', '{}', 'null', '{"func":"AAAA","auth":[]}']) assert.equal((await post(body)).status, 400);
  assert.equal((await post('x'.repeat(50_000))).status, 413);
});

test('one address can only ask so often', async () => {
  const from = { 'x-forwarded-for': '203.0.113.7' };
  const answers = [];
  for (let i = 0; i < 31; i++) answers.push((await post('{}', from)).status);
  assert.deepEqual([answers[0], answers[29], answers[30]], [400, 400, 429]);
});
