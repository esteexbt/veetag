// This person's tags, money and finds, as the pages use them.
import type { History, Mine, State } from './chain/index.ts';
import { peek, put } from './kept.ts';
import { behind, useLive } from './live.ts';
import { dollars } from './words.ts';

/** The Stellar code is heavy, so it loads after the first screen is up. */
export const chain = () => import('./chain/index.ts');

export const now = () => Math.floor(Date.now() / 1000);
/** How long a finder is protected, in seconds. */
export const WINDOW = 3 * 24 * 60 * 60;

/** This person's tags. `locked` counts the ones only another device can open. */
export type List = { tags: Thing[]; locked: number };
/** `missing`: its owner says it's lost and put no reward on it, so only this phone knows. */
export type Thing = Mine & { missing?: boolean };
export async function loadTags(me: string): Promise<List> {
  const { tags, locked } = await (await chain()).myTags(me);
  return { tags: tags.map(withMarks), locked };
}

/** What the owner has said about their things that Stellar has no word for, or doesn't show yet. */
type Marks = { missing: string[]; home: string[] };
const marks = (): Marks => peek<Marks>('marks') ?? { missing: [], home: [] };
const claimOf = ({ id, claims }: Mine) => `${id} ${claims}`;
function withMarks(tag: Mine): Thing {
  const { missing, home } = marks();
  const isBack = tag.isBack || (!!tag.finder && home.includes(claimOf(tag)));
  return { ...tag, isBack, missing: missing.includes(tag.id) };
}
function mark(tag: Mine, change: (before: Marks) => Marks) {
  put('marks', change(marks()));
  edit(tag.secret, withMarks(tag));
}
export const markMissing = (tag: Mine) => mark(tag, ({ missing, home }) => ({ home, missing: [...missing, tag.id] }));
export const markHome = (tag: Mine) =>
  mark(tag, ({ missing, home }) => ({
    missing: missing.filter((id) => id !== tag.id),
    home: tag.finder ? [...home, claimOf(tag)] : home,
  }));
/** Someone has it now and is waiting to hand it over. */
export const isFound = ({ finder, isBack }: Mine) => !!finder && !isBack;

export const useTags = (me: string) => useLive(() => loadTags(me), 8000, [me], 'tags');
export const useTag = (me: string, secret: string) => useTags(me).value?.tags.find((tag) => tag.secret === secret);

export function addTag(tag: Mine) {
  const { tags, locked } = peek<List>('tags') ?? { tags: [], locked: 0 };
  put('tags', { tags: [tag, ...tags], locked });
}
/** Change one tag on screen, or take it off with null. Gives back a way to undo it. */
export function edit(secret: string, change: Partial<Thing> | null): () => void {
  const before = peek<List>('tags');
  if (!before) return () => {};
  const tags = before.tags.flatMap((tag) => (tag.secret !== secret ? tag : change ? { ...tag, ...change } : []));
  put('tags', { ...before, tags });
  return () => put('tags', before);
}

/** A tag someone scanned. `tag` is missing when nobody has registered it. */
export type Scan = { id: string; tag?: State };
const scanName = (secret: string) => `look ${secret}`;
export const useScan = (secret: string) =>
  useLive(
    async (): Promise<Scan> => {
      const { look, nameOf } = await chain();
      return { id: nameOf(secret), tag: await look(secret) };
    },
    2000,
    [secret],
    scanName(secret),
  );
/** Change a scanned tag on screen. Gives back a way to undo it. */
export function editScan(secret: string, change: Partial<State>): () => void {
  const before = peek<Scan>(scanName(secret));
  if (!before?.tag) return () => {};
  put(scanName(secret), { ...before, tag: { ...before.tag, ...change } });
  return () => put(scanName(secret), before);
}

export const useBalance = (me: string) => useLive(async () => (await chain()).balance(me), 8000, [me], 'balance').value;
/** What happened to this person's money. */
export const useHistory = (me: string) =>
  useLive(async () => (await chain()).history(me, peek<History>('history')), 10000, [me], 'history').value?.moves;
/** Move the balance on screen. Gives back a way to undo it. */
export function spend(units: bigint): () => void {
  const before = peek<bigint>('balance');
  if (before === undefined) return () => {};
  put('balance', before - units);
  return () => put('balance', before);
}
/** Free test dollars, once a day. */
export async function collect(me: string) {
  const { sent, done } = await (await chain()).collect(me);
  behind(done, { undo: spend(-dollars(50)), busy: 'Getting it…', good: 'Here it is', sent });
}

/** The items this person has said they found, so the page can tell when they're paid. */
export type Claim = { secret: string; returns: number; reward: string };
const CLAIMS = 'veetag.claims';
export const claims = (): Claim[] => JSON.parse(localStorage.getItem(CLAIMS) ?? '[]');
const setClaims = (all: Claim[]) => localStorage.setItem(CLAIMS, JSON.stringify(all));
const without = (secret: string) => claims().filter((claim) => claim.secret !== secret);
export const keepClaim = (claim: Claim) => setClaims([claim, ...without(claim.secret)]);
export const dropClaim = (secret: string) => setClaims(without(secret));

/** What a chat is kept under. */
export const talkName = (id: string, claim: number) => `chat ${id} ${claim}`;
