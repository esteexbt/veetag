// Where a person's money went, read from Stellar itself. It remembers a week, so what has
// been read before is kept on the phone and only the new part is asked for.
import { type rpc, StrKey, scValToNative, type xdr } from '@stellar/stellar-sdk';
import { toText } from '../bytes.ts';
import { server } from './network.ts';
import live from './testnet.json' with { type: 'json' };
import { person } from './values.ts';

/** `locked` and `returned` are a reward going in and coming back. `earned` is one paid to this person. */
export type MoveKind = 'collected' | 'locked' | 'returned' | 'earned' | 'sent' | 'received';
/** `id` is the tag it was about, and `hash` the transaction anyone can look up. */
export type Move = { key: string; kind: MoveKind; amount: bigint; at: number; hash: string; id?: string };
export type History = { moves: Move[]; upTo?: string };

const KEEP = 60;
const MARGIN = 100; // The oldest ledgers can disappear while we ask for them.

/** Every payment that touched this person since `upTo`, and where to start next time. */
async function eventsSince(who: string, upTo?: string): Promise<{ events: rpc.Api.EventResponse[]; upTo: string }> {
  const me = person(who).toXdr('base64');
  const filters: rpc.Api.EventFilter[] = [
    {
      type: 'contract',
      contractIds: [live.token],
      topics: [
        ['*', me, '**'],
        ['*', '*', me, '**'],
      ],
    },
  ];
  const events: rpc.Api.EventResponse[] = [];
  let from = upTo;
  const startLedger = from ? 0 : (await server.getHealth()).oldestLedger + MARGIN;
  // Each answer covers part of the week, so keep asking until it reaches now.
  for (;;) {
    const page = await server.getEvents({ filters, limit: 200, ...(from ? { cursor: from } : { startLedger }) });
    events.push(...page.events);
    const isEnd = page.cursor === from || ledgerOf(page.cursor) >= page.latestLedger;
    from = page.cursor;
    if (isEnd) return { events, upTo: from };
  }
}
/** A place in Stellar's list of events starts with its ledger. */
const ledgerOf = (cursor: string) => Number(BigInt(cursor.split('-')[0]) >> 32n);

/** What Veetag's own contract said in a transaction: what was done, and to which tag. */
async function aboutTag(hash: string): Promise<{ what?: string; id?: string }> {
  const tx = await server.getTransaction(hash);
  return 'events' in tx ? tagIn(tx.events.contractEventsXdr.flat()) : {};
}
const topicsOf = (event: xdr.ContractEvent) => event.body.v0.topics.map((topic) => scValToNative(topic));
const isFrom = (event: xdr.ContractEvent, contract: string) =>
  !!event.contractId && StrKey.encodeContract(event.contractId.value) === contract;
function tagIn(events: xdr.ContractEvent[]): { what?: string; id?: string } {
  for (const event of events.filter((one) => isFrom(one, live.veetag))) {
    const [what, tag] = topicsOf(event);
    if (tag instanceof Uint8Array) return { what, id: toText(tag) };
  }
  return {};
}

/** Money one person got from another in a transaction. What people do with their own money isn't news to them. */
export function paymentsIn(events: xdr.ContractEvent[]): { kind: 'reward' | 'money'; to: string; amount: bigint }[] {
  const isReward = tagIn(events).what === 'paid';
  return events
    .filter((event) => isFrom(event, live.token))
    .flatMap((event) => {
      const [name, from, to] = topicsOf(event);
      const isOwn = to === live.veetag || from === to || (from === live.veetag && !isReward);
      if (name !== 'transfer' || isOwn) return [];
      return [{ kind: isReward ? 'reward' : 'money', to, amount: BigInt(scValToNative(event.body.v0.data)) }];
    });
}

async function moveFrom(event: rpc.Api.EventResponse, me: string): Promise<Move | undefined> {
  const [name, from, to] = event.topic.map((topic) => scValToNative(topic));
  const move = {
    key: event.id,
    amount: BigInt(scValToNative(event.value)),
    at: Date.parse(event.ledgerClosedAt) / 1000,
    hash: event.txHash,
  };
  if (name === 'mint') return { ...move, kind: 'collected' };
  if (name !== 'transfer') return undefined;
  if (from !== live.veetag && to !== live.veetag) return { ...move, kind: from === me ? 'sent' : 'received' };
  const { what, id } = await aboutTag(event.txHash);
  return { ...move, id, kind: to === live.veetag ? 'locked' : what === 'taken_back' ? 'returned' : 'earned' };
}

/** What happened to this person's money, newest first. `before` is what was already known. */
export async function history(me: string, before: History = { moves: [] }): Promise<History> {
  // A phone that has been away for more than a week starts again from the oldest Stellar has.
  const { events, upTo } = await eventsSince(me, before.upTo).catch(() => eventsSince(me));
  const known = new Set(before.moves.map(({ key }) => key));
  const fresh = await Promise.all(events.filter(({ id }) => !known.has(id)).map((event) => moveFrom(event, me)));
  const moves = [...fresh.filter((move) => move !== undefined), ...before.moves];
  return { moves: moves.sort((a, b) => b.at - a.at).slice(0, KEEP), upTo };
}
