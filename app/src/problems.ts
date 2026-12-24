// What went wrong, in words for the person it happened to.
import { useEffect, useState } from 'preact/hooks';
import { Refused, Told } from './errors.ts';
import { feel } from './feel.ts';

/** What the Veetag contract's errors mean. Numbers match `Error` in contracts/veetag/src/types.rs. */
const veetag: Record<number, string> = {
  1: 'That tag already exists.',
  2: "This tag isn't registered.",
  5: "There's no reward on this right now.",
  6: 'Someone else has already said they found this.',
  7: 'This chat has ended.',
  9: 'This is your own tag.',
  10: 'The owner is taking the reward back.',
  11: 'You have 100 tags. Delete one you no longer use.',
  12: 'That message is too long.',
  13: 'Take the reward back first.',
  14: 'That name is too long.',
  15: 'That message was already sent.',
};
const BROKE = "You don't have enough money for that.";
const TODAY = "You've had today's $50. Come back tomorrow.";
/** The money contracts count from 1 too, so these actions have words of their own. */
const elsewhere: Record<string, string> = { 'transfer 10': BROKE, 'add_reward 10': BROKE, 'collect 1': TODAY };

export const CANCELLED = 'Cancelled. Nothing happened.';
/** Changing your mind isn't an error, and neither is coming back too soon. These aren't red. */
export const isCalm = (words: string) => words === CANCELLED || words === TODAY;

/** Signs of a problem in someone else's words, and ours for it. The first that fits wins. */
const signs: [sign: RegExp, words: string][] = [
  [/NotAllowed|abort|cancel/i, CANCELLED],
  [/balance is not sufficient|resulting balance/i, BROKE],
  [/not found on-chain|birth claim|No account/i, 'That passkey has no Veetag account. Try the one you signed up with.'],
  [/WalletNotConnected|not connected/i, 'Sign out, then sign in again.'],
  [/Too many tries/, 'Too many tries. Wait a minute.'],
  [/fetch|network/i, "You're offline. Check your connection and try again."],
];

/** Everything an error says. Some carry the useful part inside, as an object rather than words. */
function wordsOf(error: unknown): string {
  const { name, message, cause, originalError } = (error ?? {}) as Error & { originalError?: unknown };
  const inside = originalError ?? cause;
  const more = inside ? ((inside as Error).message ?? JSON.stringify(inside)) : '';
  return `${name ?? ''} ${message ?? error} ${more}`;
}

export function explain(error: unknown): string {
  if (error instanceof Told) return error.message;
  if (error instanceof Refused) {
    const words = elsewhere[`${error.method} ${error.code}`] ?? veetag[error.code];
    if (words) return words;
  }
  const text = wordsOf(error);
  const known = signs.find(([sign]) => sign.test(text));
  if (known) return known[1];
  console.error(error);
  return navigator.onLine === false ? signs.at(-1)![1] : "That didn't go through. Try again.";
}

/** One action at a time. `busy` holds the words to show while it runs. */
export function useDo() {
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  useEffect(() => {
    if (problem !== CANCELLED) return;
    const gone = setTimeout(() => setProblem(''), 4000);
    return () => clearTimeout(gone);
  }, [problem]);
  const run = async (action: () => Promise<unknown>, words = 'Waiting for you…') => {
    if (busy) return;
    setBusy(words);
    setProblem('');
    try {
      await action();
    } catch (error) {
      const words = explain(error);
      setProblem(words);
      if (!isCalm(words)) feel('bad');
    } finally {
      setBusy('');
    }
  };
  return { busy, problem, run, setProblem };
}
