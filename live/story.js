// Plays the whole Veetag story on Stellar's real test network with two brand
// new people, checks every balance, and links to every transaction.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { UNIT, as, dollars, hold, network, newPerson, run, txLink } from './stellar.js';
import { newTag, prove } from './tag.js';

const live = JSON.parse(await readFile(new URL('./testnet.json', import.meta.url), 'utf8'));
const say = (text) => console.log(`\n${text}`);
const link = (what, hash) => console.log(`  ${what}: ${txLink(hash)}`);

say(`Veetag on Stellar's test network\n  Contract: https://stellar.expert/explorer/testnet/contract/${live.veetag}`);

say('Two new people arrive: Ada owns a bag, Bola will find it.');
const [ada, bola] = await Promise.all([newPerson(), newPerson()]);
await Promise.all([ada, bola].map((who) => hold(who, live.assetCode, live.assetIssuer)));

const [asAda, asBola, faucet, money] = await Promise.all([
  as(ada, live.veetag),
  as(bola, live.veetag),
  as(ada, live.testDollars),
  as(ada, live.token),
]);
const balance = async (who) => (await money.balance({ id: who })).result;
const expect = async (who, name, units) => {
  assert.equal(await balance(who), units, `${name} should have ${dollars(units)}`);
  console.log(`  ${name} has ${dollars(units)}`);
};
const [Ada, Bola] = [ada.publicKey(), bola.publicKey()];

await run(faucet.collect({ to: Ada }));
await expect(Ada, 'Ada', 50n * UNIT);

const bag = newTag();
const tag = bag.rawPublicKey();
const sticker = (action, who) => prove(bag, action, live.veetag, who);

say('1. Ada makes a tag. It costs her nothing.');
link('Tag', (await run(asAda.register({ owner: Ada, tag, label: new Uint8Array(), proof: sticker('register', Ada) }))).hash);
await expect(Ada, 'Ada', 50n * UNIT);

say('2. She loses the bag and locks a $10 reward.');
link('Reward', (await run(asAda.add_reward({ tag, amount: 10n * UNIT }))).hash);
await expect(Ada, 'Ada', 40n * UNIT);

say('3. Bola scans the sticker and says "I found it".');
link('Found', (await run(asBola.found({ tag, finder: Bola, note: new Uint8Array(), proof: sticker('found', Bola) }))).hash);

say('4. Ada tries to take the money back while Bola is on the way.');
const early = await run(asAda.take_back({ tag }));
link('Refused for now', early.hash);
assert.equal(early.result.tag, 'WaitUntil');
await expect(Ada, 'Ada', 40n * UNIT);

say('5. They meet. Ada sees her bag and pays.');
const paid = await run(asAda.pay({ tag, finder: Bola }));
link('Paid', paid.hash);
assert.equal(paid.result, 10n * UNIT);
await expect(Bola, 'Bola', 10n * UNIT);

say('6. She loses it again. Nobody finds it, so she takes everything back.');
link('Reward', (await run(asAda.add_reward({ tag, amount: 15n * UNIT }))).hash);
const back = await run(asAda.take_back({ tag }));
link('Money back', back.hash);
assert.equal(back.result.tag, 'Done');
await expect(Ada, 'Ada', 40n * UNIT);

say(`Every balance was right. Network: ${network.networkPassphrase}`);
