// The one place that knows which Stellar network this is, and how to ask it things.
import { contract, rpc, type xdr } from '@stellar/stellar-sdk';

export const network = {
  rpcUrl: 'https://soroban-testnet.stellar.org',
  networkPassphrase: 'Test SDF Network ; September 2015',
};
export const server = new rpc.Server(network.rpcUrl);

/**
 * Stellar's public server sometimes drops a question. Asking again is safe, because
 * none of these change anything.
 */
export function askAgain(talker: object) {
  const talk = talker as Record<string, (...args: unknown[]) => Promise<unknown>>;
  for (const name of ['pollTransaction', 'simulateTransaction', 'getLatestLedger', 'getLedgerEntries', 'getEvents']) {
    const once = talk[name].bind(talk);
    talk[name] = async (...args) => {
      for (let wait = 500; ; wait *= 2) {
        try {
          return await once(...args);
        } catch (error) {
          if (wait > 2000) throw error;
          await new Promise((next) => setTimeout(next, wait));
        }
      }
    };
  }
}
askAgain(server);

/** One call to one contract. */
export type Step = [contractId: string, method: string, args: xdr.ScVal[]];

export const call = ([contractId, method, args]: Step) =>
  contract.AssembledTransaction.build<xdr.ScVal>({
    ...network,
    server,
    contractId,
    method,
    args,
    parseResultXdr: (value) => value,
  });

/** Ask a contract something. Free, and needs no signature. */
export const ask = async (...step: Step): Promise<xdr.ScVal> => (await call(step)).result;
