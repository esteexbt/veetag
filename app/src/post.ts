// Messages on their way. A message shows at once and goes to the other phone at once, and
// Stellar keeps it a few seconds later. Until it does, it waits here, on this phone and
// locked, so closing Veetag never loses one.
import type { Find, News, Note, Talk, Word } from './chain/index.ts';
import { feel } from './feel.ts';
import { onKept, peek, put } from './kept.ts';
import { lookAgain } from './live.ts';
import { homeAgain, readWord } from './said.ts';
import { chain, claims, talkName } from './things.ts';
import { watched } from './watched.ts';

/**
 * `gone` once the other phone or Stellar has it, `landed` once it is final on Stellar, and
 * `failed` once we have stopped trying.
 */
type Out = Word & { gone?: boolean; landed?: boolean; failed?: boolean };
const isWaiting = ({ landed, failed }: Out) => !landed && !failed;
type Box = { me: string; out: Out[] };
const TRIES = 4;
const pause = (ms: number) => new Promise((next) => setTimeout(next, ms));

const { changed, useChanges } = watched();
export const usePost = useChanges;

const boxName = ({ id, claim }: Find) => `out ${id} ${claim}`;
const findIn = (name: string): Find => {
  const [, id, claim] = name.split(' ');
  return { id, claim: Number(claim) };
};
const outOf = (find: Find) => peek<Box>(boxName(find))?.out ?? [];
function setOut(find: Find, me: string, out: Out[]) {
  put(boxName(find), { me, out } satisfies Box);
  changed();
}
const mark = (find: Find, me: string, keys: string[], change: Partial<Out>) =>
  setOut(
    find,
    me,
    outOf(find).map((one) => (keys.includes(one.key) ? { ...one, ...change } : one)),
  );

/** Messages that came straight from the other phone. Only in memory: Stellar will have them soon. */
const arrived = new Map<string, Note[]>();

/** A chat with everything still on its way in it too. */
export function withPost(find: Find, talk: Talk | undefined, owner: boolean): Talk | undefined {
  if (!talk) return undefined;
  const have = new Set(talk.notes.map(({ key, fromOwner }) => `${fromOwner} ${key}`));
  const out = outOf(find).map(
    ({ key, text, gone, failed }): Note => ({
      fromOwner: owner,
      at: Math.floor(Number(key) / 1000),
      key,
      ...readWord(text, owner),
      state: failed ? 'failed' : gone ? undefined : 'sending',
    }),
  );
  const loose = [...(arrived.get(boxName(find)) ?? []), ...out].filter(
    ({ key, fromOwner }) => !have.has(`${fromOwner} ${key}`),
  );
  if (!loose.length) return talk;
  const notes = [...talk.notes, ...loose.sort((a, b) => Number(a.key) - Number(b.key))];
  return { ...talk, notes, open: talk.open && !notes.some(({ isBack }) => isBack) };
}

/** The owner has it in their hands, and no payment will say so. This tells the finder, and closes the return. */
export function sayItsHome(find: Find, me: string) {
  post(find, me, homeAgain('I have it back. Thank you so much!'));
}

/** The sticker's secret, if this phone found the thing. It opens the owner's bell. */
async function secretFor(id: string): Promise<string | undefined> {
  const { nameOf } = await chain();
  return claims().find((mine) => nameOf(mine.secret) === id)?.secret;
}

/** Someone opened a chat, so have everything ready for their first message. */
export async function warmUp(find: Find, me: string) {
  const { getReady } = await chain();
  fetch('/api/send').catch(() => {});
  await getReady(find, me, await secretFor(find.id));
}

let newest = 0;
/** Show it, ring it and write it down, all at the same moment. */
export function post(find: Find, me: string, text: string) {
  newest = Math.max(Date.now(), newest + 1);
  const word = { key: String(newest), text };
  busy.add(boxName(find)); // It is ours to deliver, not left over from last time.
  setOut(find, me, [...outOf(find), word]);
  ringWith(find, me, word).catch(console.error);
  void deliver(find, me);
}
/** Try the ones that failed once more. */
export function postAgain(find: Find, me: string) {
  const keys = outOf(find).map(({ key }) => key);
  mark(find, me, keys, { failed: false });
  void deliver(find, me);
}

async function ringWith(find: Find, me: string, word: Word) {
  const { ring, vouch } = await chain();
  const [secret, proof] = await Promise.all([secretFor(find.id), vouch(find, me, word)]);
  if (await ring(find, me, { kind: 'note', ...word, proof }, secret)) mark(find, me, [word.key], { gone: true });
}

const busy = new Set<string>(); // Chats this visit is already sending in.
const flying = new Map<string, number>(); // How many notes are on their way, for each chat.
const AT_ONCE = 3; // More than this only fills the fee service's lanes. The rest share the next note.
const held = new Set<string>(); // Chats with more to send once a note lands.

/** Write down everything that isn't on Stellar yet, in one note. */
async function deliver(find: Find, me: string, left = TRIES): Promise<void> {
  const name = boxName(find);
  const { pack, say, thatFit } = await chain();
  const waiting = outOf(find).filter(isWaiting);
  if (!waiting.length) return;
  const words = thatFit(waiting);
  const inAir = flying.get(name) ?? 0;
  if (inAir && (inAir >= AT_ONCE || words.length < waiting.length)) {
    held.add(name);
    return;
  }
  held.delete(name);
  const keys = (words.length ? words : waiting).map(({ key }) => key);
  if (!words.length) return giveUp(find, me, keys);
  flying.set(name, inAir + 1);
  try {
    const { sent, done } = await say(find.id, find.claim, me, pack(words));
    sent.then(() => mark(find, me, keys, { gone: true })).catch(() => {});
    await done;
    mark(find, me, keys, { landed: true });
  } catch (error) {
    console.debug(error); // Often a newer note, with the same words in it, got there first.
  }
  flying.set(name, (flying.get(name) ?? 1) - 1);
  const still = await settle(find, me);
  const ours = still.filter((key) => keys.includes(key));
  if (ours.length && left <= 1) giveUp(find, me, ours);
  else if (ours.length) {
    await pause((TRIES - left + 1) * 800);
    return deliver(find, me, left - 1);
  } else if (held.has(name) || (still.length && !flying.get(name))) return deliver(find, me);
}

/** Look at what Stellar has now, and let go of everything that shows up there. Gives the keys still waiting. */
async function settle(find: Find, me: string): Promise<string[]> {
  const { talk } = await chain();
  const now = await talk(find.id, find.claim, me).catch(console.error);
  if (now) {
    put(talkName(find.id, find.claim), now);
    // One of Stellar's servers may be a moment behind. What isn't there yet stays on screen from here.
    const has = new Set(now.notes.map(({ key }) => key));
    setOut(
      find,
      me,
      outOf(find).filter(({ key }) => !has.has(key)),
    );
  }
  return outOf(find)
    .filter(isWaiting)
    .map(({ key }) => key);
}

function giveUp(find: Find, me: string, keys: string[]) {
  mark(find, me, keys, { failed: true });
  feel('bad');
}

/** What a notification about a message carries. */
export type Letter = Find & News;
/** The other phone sent this straight to us. Show it now, without waiting for Stellar. */
export async function receive({ id, claim, text = '', key, proof }: Letter, me: string) {
  if (!key || !proof) return;
  const find = { id, claim };
  const { hear, once } = await chain();
  const note = await hear(find, me, { key, text }, proof);
  if (!note) return;
  arrived.set(boxName(find), once([...(arrived.get(boxName(find)) ?? []), note]));
  changed();
  lookAgain();
}

// Back from somewhere with no network: whatever couldn't go, goes now.
addEventListener('online', () => {
  for (const name of busy) {
    const { me, out } = peek<Box>(name) ?? { me: '', out: [] };
    if (out.some(({ failed }) => failed)) postAgain(findIn(name), me);
  }
});

// Left over from last time: Veetag was closed before Stellar had them.
onKept((name, value) => {
  if (!name.startsWith('out ') || busy.has(name)) return;
  busy.add(name);
  const { me, out } = value as Box;
  const find = findIn(name);
  if (out.length)
    void settle(find, me).then((still) => {
      if (still.length) void deliver(find, me);
    });
});
