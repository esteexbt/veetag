// Money, time and names, the way people say them.

const UNITS = 10_000_000; // One dollar, in the smallest part Stellar counts.

export const money = (units: bigint) => `$${(Number(units) / UNITS).toFixed(2)}`;
export const dollars = (whole: number) => BigInt(whole) * BigInt(UNITS);
/** What someone typed, in units. Nothing sensible is nothing. */
export const toUnits = (typed: string) => BigInt(Math.round((Number(typed) || 0) * 100)) * BigInt(UNITS / 100);
/** Only what an amount can have in it: numbers, and at most two after the dot. */
export const amountIn = (typed: string) =>
  typed
    .replace(/[^\d.]/g, '')
    .replace(/(\.\d{0,2}).*/, '$1')
    .slice(0, 8);

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'} ago`;
export function ago(seconds: number): string {
  const minutes = Math.max(0, Math.round((Date.now() / 1000 - seconds) / 60));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return count(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  return hours < 24 ? count(hours, 'hour') : count(Math.round(hours / 24), 'day');
}

const say = (seconds: number, how: Intl.DateTimeFormatOptions) =>
  new Date(seconds * 1000).toLocaleString(undefined, how);
/** "23 December 2026" */
export const date = (seconds: number) => say(seconds, { day: 'numeric', month: 'long', year: 'numeric' });
/** "23 Dec", where there is little room. */
export const shortDate = (seconds: number) => say(seconds, { day: 'numeric', month: 'short' });
/** "Wednesday 14:30" */
export const day = (seconds: number) => say(seconds, { weekday: 'long', hour: 'numeric', minute: '2-digit' });

/** "keys" takes keys', "bag" takes bag's. */
export const owns = (name: string) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);
/** "Black backpack" and "My black backpack" become "Your black backpack", but "ID card" and "MacBook" keep their capitals. */
export function yours(name: string, your: 'Your' | 'your' = 'Your') {
  const bare = name.replace(/^my +(?=\S)/i, '');
  return `${your} ${/^[A-Z][a-z]+( |$)/.test(bare) ? bare[0].toLowerCase() + bare.slice(1) : bare}`;
}
/** "Your keys have", "Your bag has". */
export const hasOrHave = (name: string) => (/[^s]s$/i.test(name) ? 'have' : 'has');
