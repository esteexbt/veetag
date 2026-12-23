// The money in a person's wallet.
import { scValToNative } from '@stellar/stellar-sdk';
import { act } from './act.ts';
import { ask } from './network.ts';
import live from './testnet.json' with { type: 'json' };
import { person, units } from './values.ts';

export const balance = async (who: string): Promise<bigint> =>
  scValToNative(await ask(live.token, 'balance', [person(who)]));

/** Free test dollars, once a day. */
export const collect = (who: string) => act([live.testDollars, 'collect', [person(who)]]);

export const sendMoney = (from: string, to: string, amount: bigint) =>
  act([live.token, 'transfer', [person(from), person(to), units(amount)]]);
