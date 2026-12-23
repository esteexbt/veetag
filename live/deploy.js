// Puts Veetag on Stellar's test network and writes the addresses to testnet.json.
// Build first: stellar contract build --locked --optimize=false
// `npm run deploy` starts from nothing. `npm run deploy -- veetag` replaces only
// Veetag, so everyone keeps the test dollars they already have. `-- doorbell`
// replaces only the doorbell, which turns everyone's notifications off until they open the app.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { Asset, Operation, TransactionBuilder, contract } from '@stellar/stellar-sdk';
import { as, network, newPerson, run, send, server, txLink } from './stellar.js';

const built = (name) =>
  readFile(new URL(`../target/wasm32v1-none/release/${name}.wasm`, import.meta.url));

/** Send one contract operation, with its network cost worked out first. */
async function invoke(key, operation) {
  const account = await server.getAccount(key.publicKey());
  const tx = await server.prepareTransaction(
    new TransactionBuilder(account, {
      fee: '1000000',
      networkPassphrase: network.networkPassphrase,
    })
      .addOperation(operation)
      .setTimeout(120)
      .build(),
  );
  tx.sign(key);
  const sent = await server.sendTransaction(tx);
  if (sent.status === 'ERROR') throw new Error(`Stellar refused the transaction ${sent.hash}`);
  const done = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (done.status !== 'SUCCESS') throw new Error(`The transaction failed: ${txLink(sent.hash)}`);
  return sent.hash;
}

async function deploy(key, name, args) {
  const wasm = await built(name);
  await invoke(key, Operation.uploadContractWasm({ wasm }));
  const wasmHash = createHash('sha256').update(wasm).digest('hex');
  const sent = await (
    await contract.Client.deploy(args, {
      ...network,
      wasmHash,
      publicKey: key.publicKey(),
      ...contract.basicNodeSigner(key, network.networkPassphrase),
    })
  ).signAndSend();
  return { id: sent.result.options.contractId, wasmHash, hash: sent.sendTransactionResponse.hash };
}

const file = new URL('./testnet.json', import.meta.url);

/** Test dollars, and the contract that gives them out. */
async function makeMoney(deployer) {
  const assetCode = 'TESTUSD';
  const issuer = await newPerson();
  const asset = new Asset(assetCode, issuer.publicKey());
  const token = asset.contractId(network.networkPassphrase);
  await invoke(issuer, Operation.createStellarAssetContract({ asset }));
  const testDollars = await deploy(deployer, 'test_dollars', { token });

  // Hand the test dollars to their contract, then lock the issuing account for
  // good, so from here nobody can print any except by collecting them.
  const money = await as(issuer, token);
  await run(money.set_admin({ new_admin: testDollars.id }));
  await send(issuer, Operation.setOptions({ masterWeight: 0 }));
  return { token, assetCode, assetIssuer: issuer.publicKey(), testDollars: testDollars.id };
}

const deployer = await newPerson();
const only = process.argv[2];
const before = only && JSON.parse(await readFile(file, 'utf8'));
const { token, assetCode, assetIssuer, testDollars } = before || (await makeMoney(deployer));
const veetag =
  only === 'doorbell'
    ? { id: before.veetag, wasmHash: before.veetagWasmHash, hash: before.deployedIn }
    : await deploy(deployer, 'veetag', { token });
const doorbell = only === 'veetag' ? before.doorbell : (await deploy(deployer, 'doorbell', null)).id;

const live = {
  network: 'testnet',
  veetag: veetag.id,
  veetagWasmHash: veetag.wasmHash,
  token,
  assetCode,
  assetIssuer,
  testDollars,
  doorbell,
  deployedIn: veetag.hash,
};
await writeFile(file, `${JSON.stringify(live, null, 2)}\n`);
console.log(live);
