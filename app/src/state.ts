// Where the person is in the app, who they are, and what is happening.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Mine } from './chain/tags';
import { emptySafe, lockAway, unlockAll } from './safe';

export type View =
  | { name: 'home' | 'scan' | 'chats' | 'money' | 'add' | 'account' | 'privacy' | 'terms' }
  | { name: 'tag' | 'lost' | 'pay' | 'wallpaper'; secret: string; fresh?: boolean }
  | { name: 'chat'; id: string; claim: number }
  | { name: 'finder'; secret: string };

/** The Stellar code is heavy, so it loads after the first screen is up. */
export const chain = () => import('./chain/tags');
export const wallet = () => import('./chain/wallet');

/** How a page arrives: over the last one, back under it, or side by side with it. */
export type Motion = 'push' | 'pop' | 'swap';
/** `scanned` is for a page someone landed on from a sticker, with nothing of ours behind it. */
type Place = { view: View; depth: number; scanned?: boolean };
export type Page = { id: number; view: View; me: string | null; motion?: Motion; leaving?: Motion; top: number };

const tabs = ['home', 'scan', 'chats', 'money'];
export const isTab = (view: View) => tabs.includes(view.name);
/** Pages with the same logo and menu. Moving between them is a change of content, not of place. */
const level = (view: View) => isTab(view) || view.name === 'account';
history.scrollRestoration = 'manual';
const scrolls: number[] = []; // Where each earlier page was scrolled to.

function first(): View {
  const secret = location.hash.slice(1);
  if (location.pathname === '/t' && secret) return { name: 'finder', secret };
  const [, id, claim] = /^chat=([\w-]{43})\.(\d+)$/.exec(secret) ?? []; // A tapped notification.
  if (id) return { name: 'chat', id, claim: Number(claim) };
  const page = location.pathname.slice(1);
  return { name: page === 'scan' || page === 'privacy' || page === 'terms' ? page : 'home' };
}
const landed = (): Place => { const view = first(); return { view, depth: 0, scanned: view.name === 'finder' }; };
let place: Place = history.state?.view ? history.state : landed();
history.replaceState(place, '');
if (place.view.name === 'chat' && !place.depth) {
  // Home goes behind it, so back doesn't close the app.
  history.replaceState({ view: { name: 'home' }, depth: 0 }, '', '/');
  history.pushState((place = { ...place, depth: 1 }), '');
}

let show: (view: View, motion: Motion) => void = () => {};
export const depth = () => place.depth;
export const scanned = () => !!place.scanned;

/**
 * Someone who came from a sticker has no page of ours behind them, so going back would
 * close the tab, and their chat with it. Once they are part of a chat, put home behind it.
 */
export function putHomeBehind() {
  if (!place.scanned || place.depth) return;
  const here = location.href;
  history.replaceState({ view: { name: 'home' }, depth: 0 }, '', '/');
  place = { ...place, depth: 1 };
  scrolls[0] = 0;
  history.pushState(place, '', here);
}

export function go(view: View, instead = false) {
  const swap = isTab(view) && level(place.view);
  if (swap && view.name === place.view.name) return scrollTo({ top: 0, behavior: 'smooth' });
  if (swap && view.name === 'home') return goHome('swap');
  instead ||= swap && place.view.name !== 'home';
  const from = place.view;
  scrolls[place.depth] = instead ? 0 : scrollY;
  place = { view, depth: instead ? place.depth : place.depth + 1 };
  scrolls[place.depth] = 0;
  if (instead) history.replaceState(place, '');
  else history.pushState(place, '');
  show(view, level(view) && level(from) ? 'swap' : 'push');
}

/** Back to the start, whatever was opened on the way. */
export function goHome(motion: Motion = 'pop') {
  const { depth: steps } = place;
  scrolls[0] = 0;
  const arrive = () => {
    place = { view: { name: 'home' }, depth: 0 };
    history.replaceState(place, '', '/');
    show(place.view, motion);
  };
  if (!steps) return arrive();
  skip = arrive;
  history.go(-steps);
}
let skip: (() => void) | undefined;
export const goBack = () => (place.depth ? history.back() : goHome());

/** Whoever is signed in on this phone. */
const ME = 'veetag.me';
let tell: (address: string | null) => void = () => {};
export const setMe = (address: string | null) => {
  if (address) localStorage.setItem(ME, address);
  else localStorage.removeItem(ME);
  tell(address);
};

const LENGTH = 460; // Long enough for the slowest movement in styles.css.

/** The pages on screen: one, or two while one gives way to the other. */
export function usePages(): Page[] {
  const [pages, setPages] = useState<Page[]>(() => [{ id: 0, view: place.view, me: localStorage.getItem(ME), top: 0 }]);
  useEffect(() => {
    let settle = 0;
    const move = (view: View, motion: Motion, still = false, who?: string | null) => {
      clearTimeout(settle);
      const top = scrollY;
      setPages((now) => {
        const old = now[now.length - 1];
        const next = { id: old.id + 1, view, me: who === undefined ? old.me : who, top: scrolls[place.depth] ?? 0 };
        return still ? [next] : [{ ...old, motion: undefined, leaving: motion, top }, { ...next, motion }];
      });
      settle = window.setTimeout(() => setPages((now) => now.slice(-1).map((page) => ({ ...page, motion: undefined }))), LENGTH);
    };
    show = move;
    tell = (address) => {
      // A finder who signs in carries on where they were.
      if (place.view.name === 'finder') setPages((now) => now.map((page) => ({ ...page, me: address })));
      else {
        if (!address) history.replaceState((place = { view: { name: 'home' }, depth: 0 }), '', '/');
        move(place.view, address ? 'push' : 'pop', false, address);
      }
    };
    const back = (event: PopStateEvent) => {
      if (skip) return void (skip(), (skip = undefined));
      const from = place;
      place = history.state?.view ? history.state : landed();
      const motion = level(from.view) && level(place.view) ? 'swap' : place.depth < from.depth ? 'pop' : 'push';
      // The phone may have already played its own swipe. Don't play a second one.
      move(place.view, motion, (event as { hasUAVisualTransition?: boolean }).hasUAVisualTransition);
    };
    addEventListener('popstate', back);
    return () => removeEventListener('popstate', back);
  }, []);
  return pages;
}

const problems: Record<number, string> = {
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

/** Changing your mind isn't an error, so it isn't red and it doesn't stay. */
export const CANCELLED = 'Cancelled. Nothing happened.';

/** A problem already in words for the person. */
export class Told extends Error {}

export function explain(error: unknown): string {
  if (error instanceof Told) return error.message;
  // Some errors carry the useful part inside, as an object rather than words.
  const inside = (error as { originalError?: unknown; cause?: unknown })?.originalError ?? (error as { cause?: unknown })?.cause;
  const text = `${(error as Error)?.message ?? error} ${inside ? ((inside as Error).message ?? JSON.stringify(inside)) : ''}`;
  const cause = String((error as Error)?.name ?? '');
  if (/NotAllowed|abort|cancel/i.test(cause + text)) return CANCELLED;
  if (/balance is not sufficient|resulting balance|Contract, #10\)/i.test(text)) return "You don't have enough money for that.";
  const code = Number(/Contract, #(\d+)/.exec(text)?.[1] ?? (error as { contractCode?: number })?.contractCode);
  if (problems[code]) return problems[code];
  if (!navigator.onLine || /fetch|network/i.test(text)) return "You're offline. Check your connection and try again.";
  if (/not found on-chain|birth claim|No account/i.test(text)) return "That passkey has no Veetag account. Try the one you signed up with.";
  if (/Unexpected request/.test(text)) return 'Something asked for more than this button allows, so nothing was signed.';
  if (/WalletNotConnected|not connected/i.test(cause + text)) return 'Sign out, then sign in again.';
  if (/Too many tries/.test(text)) return 'Too many tries. Wait a minute.';
  console.error(text, error);
  return "That didn't go through. Try again.";
}

/** One action at a time, with the words to show while it runs. */
export function useDo() {
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  useEffect(() => {
    if (problem !== CANCELLED) return;
    const gone = setTimeout(() => setProblem(''), 4000);
    return () => clearTimeout(gone);
  }, [problem]);
  const run = async (words: string, action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(words);
    setProblem('');
    try {
      await action();
    } catch (error) {
      setProblem(explain(error));
    } finally {
      setBusy('');
    }
  };
  return { busy, problem, run, setProblem };
}

/** Load something, keep it fresh every few seconds, and pause while the phone is away. */
/** What each page last showed. Pages open with it at once, then freshen up. */
const kept = new Map<string, unknown>();
const lasting = ['tags', 'balance']; // Also kept on the phone, for the next visit.
const slot = (name: string) => `veetag.kept.2.${name}`;
// Money is a bigint, which JSON can't write by itself.
const write = (value: unknown) => JSON.stringify(value, (key, v) => (key === 'label' ? undefined : typeof v === 'bigint' ? { $n: `${v}` } : v));
const unwrite = (saved: string) => JSON.parse(saved, (_, v) => (v && typeof v === 'object' && '$n' in v ? BigInt(v.$n) : v));
for (const name of lasting) {
  const saved = localStorage.getItem(slot(name));
  if (saved) kept.set(name, unwrite(saved));
}
/** Chats are kept too, but locked. They open a few thousandths of a second after the app does. */
const secret = (name: string) => name === 'chats' || name.startsWith('chat ');
unlockAll().then((all) => all.forEach(([name, value]) => {
  if (kept.has(name)) return;
  kept.set(name, unwrite(value));
  live.forEach((page) => page.name === name && page.set(kept.get(name)));
})).catch(console.error);
type Live = { name?: string; set: (value: unknown) => void; refresh: () => Promise<unknown> };
const live = new Set<Live>();
export const peek = <T,>(name: string) => kept.get(name) as T | undefined;
function keep(name: string, value: unknown) {
  const before = kept.get(name);
  kept.set(name, value);
  if (lasting.includes(name))
    localStorage.setItem(slot(name), write(value));
  if (secret(name) && value !== undefined && !same(kept.get(name), before)) lockAway(name, write(value)).catch(console.error);
}
/** Change what every open page shows, right now. */
export function put(name: string, value: unknown) {
  keep(name, value);
  live.forEach((page) => page.name === name && page.set(value));
}
export function forgetAll() {
  kept.clear();
  lasting.forEach((name) => localStorage.removeItem(slot(name)));
  localStorage.removeItem('veetag.tags'); // From an earlier version.
  emptySafe().catch(console.error);
}

let writes = 0;
let epoch = 0; // Goes up with every change, so an answer from before it is thrown away.
export const writing = () => writes > 0;

export type Notice = { text: string; kind: 'busy' | 'good' | 'bad' } | null;
let tellNotice: (notice: Notice) => void = () => {};
export const notify = (text: string, kind: 'good' | 'bad') => tellNotice({ text, kind });
export function useNotice(): Notice {
  const [notice, set] = useState<Notice>(null);
  useEffect(() => {
    let timer = 0;
    tellNotice = (next) => {
      clearTimeout(timer);
      set(next);
      if (next && next.kind !== 'busy') timer = window.setTimeout(() => set(null), next.kind === 'bad' ? 6000 : next.text.length > 24 ? 4000 : 1500);
    };
  }, []);
  return notice;
}

/**
 * Stellar takes a few seconds to confirm. The person has already signed, so the
 * page moves on and this waits instead. If it fails, everything is put back as it
 * was and they are told. For small free things, `sent` lets the notice finish as
 * soon as Stellar has taken it. Anything with a reward in it waits until it is final.
 */
export async function behind(done: Promise<unknown>, undo: (error: unknown) => unknown, words?: string, after?: string, sent?: Promise<unknown>) {
  writes++;
  epoch++;
  if (words) tellNotice({ text: words, kind: 'busy' });
  const finish = () => { if (words) tellNotice(after ? { text: after, kind: 'good' } : null); };
  try {
    await sent;
    if (sent) finish();
    await done;
    if (!sent) finish();
  } catch (error) {
    // True when the page has already said what went wrong.
    if (undo(error) !== true) tellNotice({ text: explain(error), kind: 'bad' });
  } finally {
    writes--;
    epoch++;
    live.forEach((page) => void page.refresh());
  }
}

/** Load something, keep it fresh every few seconds, and pause while the phone is away. */
export function useLive<T>(load: () => Promise<T>, every: number, keys: unknown[], name?: string) {
  const [value, setValue] = useState<T | undefined>(() => (name ? (kept.get(name) as T) : undefined));
  const [problem, setProblem] = useState('');
  const latest = useRef(load);
  latest.current = load;
  const has = useRef(false);
  has.current = value !== undefined;
  const refresh = async () => {
    if (writes && has.current) return; // What's on screen is ahead of Stellar. Leave it.
    const began = epoch;
    try {
      const next = await latest.current();
      if (began !== epoch) return;
      if (name) keep(name, next);
      setValue((old) => (same(old, next) ? old : next));
      setProblem('');
      return next;
    } catch (error) {
      setProblem(explain(error));
    }
  };
  useEffect(() => {
    let on = true;
    let timer = 0;
    const page: Live = { name, set: (next) => setValue(next as T), refresh };
    live.add(page);
    const loop = async () => {
      if (!document.hidden) await refresh();
      if (on) timer = window.setTimeout(loop, every);
    };
    loop();
    return () => { on = false; clearTimeout(timer); live.delete(page); };
  }, keys);
  return { value, problem, refresh };
}
const same = (a: unknown, b: unknown) => flat(a) === flat(b);
const flat = (value: unknown) => JSON.stringify(value, (_, v) => (typeof v === 'bigint' ? `${v}n` : v));

/** This person's tags. */
export type List = { tags: Mine[]; locked: number };
export const loadTags = async (me: string): Promise<List> => {
  const list = await (await chain()).myTags(me);
  import('./ring/bell').then((bell) => bell.nameThings(list)).catch(console.error);
  return list;
};
export const useTags = (me: string) => useLive(() => loadTags(me), 8000, [me], 'tags');
/** Change one tag on screen. Gives back a way to undo it. */
export function edit(secret: string, change: Partial<Mine> | null): () => void {
  const before = peek<List>('tags');
  if (before)
    put('tags', { ...before, tags: change ? before.tags.map((tag) => (tag.secret === secret ? { ...tag, ...change } : tag)) : before.tags.filter((tag) => tag.secret !== secret) });
  return () => put('tags', before);
}
/** Move the balance on screen. Gives back a way to undo it. */
export function spend(units: bigint): () => void {
  const before = peek<bigint>('balance');
  if (before === undefined) return () => {};
  put('balance', before - units);
  return () => put('balance', before);
}
export const WINDOW = 3 * 24 * 60 * 60; // How long a finder is protected, in seconds.
export const now = () => Math.floor(Date.now() / 1000);

/** Look again now, on every open page. */
export const lookAgain = () => live.forEach((page) => void page.refresh());
export const here = () => place.view;

/** The items this person has said they found, so the page can tell when they're paid. */
export type Claim = { secret: string; returns: number; reward: string };
const CLAIMS = 'veetag.claims';
export const claims = (): Claim[] => JSON.parse(localStorage.getItem(CLAIMS) ?? '[]');
export const keepClaim = (claim: Claim) =>
  localStorage.setItem(CLAIMS, JSON.stringify([claim, ...claims().filter((c) => c.secret !== claim.secret)]));
export const dropLocalClaim = (secret: string) =>
  localStorage.setItem(CLAIMS, JSON.stringify(claims().filter((c) => c.secret !== secret)));

export const money = (units: bigint) => `$${(Number(units) / 1e7).toFixed(2)}`;
export function ago(seconds: number): string {
  const minutes = Math.max(0, Math.round((Date.now() / 1000 - seconds) / 60));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}
/** "23 December 2026", or "23 Dec" when there is little room. */
export const date = (seconds: number, short = false) =>
  new Date(seconds * 1000).toLocaleDateString(undefined, short ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'long', year: 'numeric' });
/** What a chat is kept under while the app is open. */
export const talkName = (id: string, claim: number) => `chat ${id} ${claim}`;
export const day = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' });
/** "Black backpack" becomes "Your black backpack", but "ID card" and "MacBook" keep their capitals. */
/** "keys" takes keys', "bag" takes bag's. */
export const owns = (name: string) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);
export const yours = (name: string) => `Your ${/^[A-Z][a-z]+( |$)/.test(name) ? name[0].toLowerCase() + name.slice(1) : name}`;
