// Everything signed goes out in the order it was signed, so nobody waits for the last
// thing to finish before doing the next.
import { refusal } from '../errors.ts';
import { server } from './network.ts';

/** Signed, and on its way. `sent` is when Stellar has taken it, with its hash, `done` is when it is final. */
export type Doing = { sent: Promise<string>; done: Promise<unknown> };

const LOOK = 0.3; // Seconds between looks.

let last: Promise<unknown> = Promise.resolve();
let wallet: Promise<unknown> = last; // Making the wallet itself. Nothing can go out before it.
let waiting = 0;

export const nothingWaiting = () => waiting === 0;
/** Everything sent so far is final, or has failed. */
export const allDone = () => last;

function queue<T>(work: Promise<T>): Promise<T> {
  waiting++;
  const over = work
    .catch(() => {})
    .then(() => {
      waiting--;
    });
  last = Promise.all([last, over]);
  return work;
}

/** The first thing in line for a new person: their wallet. */
export function walletFirst(work: Promise<unknown>) {
  queue(work).catch(() => {});
  wallet = last;
}

/** These need nothing but the wallet, so they needn't wait their turn. */
const alone = ['register', 'collect'];
/** Nothing waits for these either. They can land in any order. */
const aside = ['hang', 'leave_note'];

/** Join the line. `write` gives what to send, and runs when it is this one's turn. */
export function join(write: () => Promise<string>, method: string, tries: number): Doing {
  const isAside = aside.includes(method);
  const sent = (isAside || alone.includes(method) ? wallet : last)
    .then(write)
    .then((body) => deliver(body, tries))
    .catch((error) => {
      throw refusal(method, error);
    });
  const final = sent.then((hash) => confirm(hash, method === 'leave_note' ? 12 : 60));
  const done = isAside ? final : queue(final);
  sent.catch(() => {}); // `done` fails with it, and that is the one people wait for.
  return { sent, done };
}

/**
 * Hand it to the fee service. Right after another action, part of Stellar may not have
 * seen that one yet, so ask again.
 */
async function deliver(body: string, tries: number): Promise<string> {
  for (let left = tries; ; left--) {
    const answer = await fetch('/api/send', {
      method: 'POST',
      keepalive: true, // It's signed, so it goes out even if they close Veetag now.
      headers: { 'content-type': 'application/json' },
      body,
    });
    const { success, hash, error } = await answer.json();
    if (success) return hash;
    if (answer.status !== 422 || left <= 1) throw new Error(error);
    await new Promise((next) => setTimeout(next, 700));
  }
}

/** Once in a while one gets lost. A message is safe to send again, so that gives up on it sooner. */
async function confirm(hash: string, seconds: number): Promise<void> {
  const attempts = Math.ceil(seconds / LOOK);
  const { status } = await server.pollTransaction(hash, { attempts, sleepStrategy: () => LOOK * 1000 });
  if (status !== 'SUCCESS') throw new Error('Stellar turned that down.');
}
