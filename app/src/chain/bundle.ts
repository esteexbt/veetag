// How messages are written inside a locked note. One note can carry several, so a message
// that isn't final yet goes along again with the next one. Whichever note Stellar takes
// first, nothing is lost, and the same message is only shown once.
import { pad } from './seal.ts';

/** `key` is when it was written, on the writer's phone. It tells two messages apart. */
export type Word = { key: string; text: string };

const NEXT = '\u0001';
const THEN = '\u0002';
const ROOM = 512 - 28; // What the contract takes, less what locking adds.

export const pack = (words: Word[]) => words.map(({ key, text }) => NEXT + key + THEN + text).join('');

/** The first message of a claim, and those from our practice owner, are just the words. */
export function unpack(note: string): Word[] {
  if (!note.startsWith(NEXT)) return [{ key: '', text: note }];
  return note
    .slice(1)
    .split(NEXT)
    .map((one) => {
      const [key, ...text] = one.split(THEN);
      return { key, text: text.join(THEN) };
    });
}

export const fits = (words: Word[]) => new TextEncoder().encode(pad(pack(words))).length <= ROOM;

/** As many as fit in one note, oldest first. */
export function thatFit(words: Word[]): Word[] {
  let count = words.length;
  while (count > 0 && !fits(words.slice(0, count))) count--;
  return words.slice(0, count);
}

const LATE = 10 * 60;
/** When something was said, in seconds: by the writer's clock, unless that is plainly wrong. */
export function saidAt(key: string, landed: number): number {
  const written = Math.floor(Number(key) / 1000);
  return key && Math.abs(landed - written) < LATE ? written : landed;
}

/** Leaves out anything that was already there. */
export function once<T extends { key?: string; fromOwner: boolean }>(notes: T[]): T[] {
  const met = new Set<string>();
  return notes.filter(({ key, fromOwner }) => {
    const name = `${fromOwner} ${key}`;
    if (!key || !met.has(name)) return met.add(name);
    return false;
  });
}
