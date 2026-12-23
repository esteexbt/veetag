// The few things every live script needs from Stellar's test network.
import {
  Asset,
  BASE_FEE,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  contract,
  rpc,
} from '@stellar/stellar-sdk';

export const network = {
  rpcUrl: 'https://soroban-testnet.stellar.org',
  networkPassphrase: Networks.TESTNET,
};
export const server = new rpc.Server(network.rpcUrl);
export const UNIT = 10_000_000n;
export const dollars = (units) => `$${Number(units) / Number(UNIT)}`;
export const txLink = (hash) => `https://stellar.expert/explorer/testnet/tx/${hash}`;

/** A new account with free test XLM for network fees. */
export async function newPerson() {
  const key = Keypair.random();
  const url = `https://friendbot.stellar.org?addr=${key.publicKey()}`;
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url).catch(() => null);
    if (response?.ok) return key;
    if (attempt === 4) throw new Error("Stellar's test faucet isn't answering. Try again soon.");
    await new Promise((done) => setTimeout(done, attempt * 2000));
  }
}

/** Send ordinary account operations and wait until they are final. */
export async function send(key, ...operations) {
  const account = await server.getAccount(key.publicKey());
  const builder = new TransactionBuilder(account, {
    fee: String(Number(BASE_FEE) * 100),
    networkPassphrase: network.networkPassphrase,
  }).setTimeout(60);
  for (const operation of operations) builder.addOperation(operation);
  const tx = builder.build();
  tx.sign(key);
  const sent = await server.sendTransaction(tx);
  if (sent.status === 'ERROR') throw new Error(`Stellar refused the transaction ${sent.hash}`);
  const done = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (done.status !== 'SUCCESS') throw new Error(`The transaction failed: ${txLink(sent.hash)}`);
  return sent.hash;
}

/** Let an account hold an asset. Passkey wallets don't need this. */
export const hold = (key, code, issuer) =>
  send(key, Operation.changeTrust({ asset: new Asset(code, issuer) }));

/** A contract, called as one person. */
export const as = (key, contractId) =>
  contract.Client.from({
    ...network,
    contractId,
    publicKey: key.publicKey(),
    ...contract.basicNodeSigner(key, network.networkPassphrase),
  });

/** Sign, send and wait. Gives back the answer and the transaction. */
export async function run(call) {
  const sent = await (await call).signAndSend();
  const answer = sent.result;
  return {
    result: typeof answer?.unwrap === 'function' ? answer.unwrap() : answer,
    hash: sent.sendTransactionResponse.hash,
  };
}
