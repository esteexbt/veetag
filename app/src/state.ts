// Where the person is in the app, who they are, and what is happening.
import { useEffect, useRef, useState } from 'preact/hooks';

export type View =
  | { name: 'home' | 'scan' | 'chats' | 'money' | 'add' | 'account' }
  | { name: 'tag' | 'lost' | 'chat' | 'pay'; secret: string; fresh?: boolean }
  | { name: 'finder'; secret: string };

/** The Stellar code is heavy, so it loads after the first screen is up. */
export const chain = () => import('./chain/tags');
export const wallet = () => import('./chain/wallet');

/** How a page arrives: over the last one, back under it, or side by side with it. */
export type Motion = 'push' | 'pop' | 'swap';
type Place = { view: View; depth: number };
export type Page = { id: number; view: View; me: string | null; motion?: Motion; leaving?: Motion; top: number };

const tabs = ['home', 'scan', 'chats', 'money'];
export const isTab = (view: View) => tabs.includes(view.name);
history.scrollRestoration = 'manual';
const scrolls: number[] = []; // Where each earlier page was scrolled to.

function first(): View {
  const secret = location.hash.slice(1);
  if (location.pathname === '/t' && secret) return { name: 'finder', secret };
  return { name: 'home' };
}
let place: Place = history.state?.view ? history.state : { view: first(), depth: 0 };
history.replaceState(place, '');

let show: (view: View, motion: Motion) => void = () => {};
export const depth = () => place.depth;

export function go(view: View, instead = false) {
  const swap = isTab(view) && (isTab(place.view) || place.view.name === 'account');
  if (swap && view.name === place.view.name) return scrollTo({ top: 0, behavior: 'smooth' });
  if (swap && view.name === 'home') return goHome('swap');
  instead ||= swap && place.view.name !== 'home';
  scrolls[place.depth] = instead ? 0 : scrollY;
  place = { view, depth: instead ? place.depth : place.depth + 1 };
  scrolls[place.depth] = 0;
  if (instead) history.replaceState(place, '');
  else history.pushState(place, '');
  show(view, swap ? 'swap' : 'push');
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

const LENGTH = 560; // Long enough for the slowest movement in styles.css.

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
      place = history.state?.view ? history.state : { view: first(), depth: 0 };
      const motion = isTab(from.view) && isTab(place.view) ? 'swap' : place.depth < from.depth ? 'pop' : 'push';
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
  7: 'The finder has cancelled.',
  9: 'This is your own tag.',
  10: 'The owner is taking the reward back.',
  11: 'You have 100 tags. Delete one you no longer use.',
  12: 'That message is too long.',
  13: 'Take the reward back first.',
  14: 'That name is too long.',
};

export function explain(error: unknown): string {
  // Some errors carry the useful part inside, as an object rather than words.
  const inside = (error as { originalError?: unknown; cause?: unknown })?.originalError ?? (error as { cause?: unknown })?.cause;
  const text = `${(error as Error)?.message ?? error} ${inside ? ((inside as Error).message ?? JSON.stringify(inside)) : ''}`;
  const cause = String((error as Error)?.name ?? '');
  if (/NotAllowed|abort|cancel/i.test(cause + text)) return "That was cancelled, so nothing happened.";
  if (/balance is not sufficient|resulting balance|Contract, #10\)/i.test(text)) return "You don't have enough money for that.";
  const code = Number(/Contract, #(\d+)/.exec(text)?.[1] ?? (error as { contractCode?: number })?.contractCode);
  if (problems[code]) return problems[code];
  if (!navigator.onLine || /fetch|network/i.test(text)) return "You're offline. Check your connection and try again.";
  if (/not found on-chain|birth claim|No account/i.test(text)) return "That passkey has no Veetag account. Try the one you signed up with.";
  if (/Unexpected request/.test(text)) return 'Something asked for more than this button allows, so nothing was signed.';
  if (/Too many tries/.test(text)) return 'Too many tries. Wait a minute.';
  console.error(text, error);
  return "That didn't go through. Try again.";
}

/** One action at a time, with the words to show while it runs. */
export function useDo() {
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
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
export function useLive<T>(load: () => Promise<T>, every: number, keys: unknown[]) {
  const [value, setValue] = useState<T>();
  const [problem, setProblem] = useState('');
  const latest = useRef(load);
  latest.current = load;
  const refresh = async () => {
    try {
      const next = await latest.current();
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
    const loop = async () => {
      if (!document.hidden) await refresh();
      if (on) timer = window.setTimeout(loop, every);
    };
    loop();
    return () => { on = false; clearTimeout(timer); };
  }, keys);
  return { value, problem, refresh };
}
const same = (a: unknown, b: unknown) => flat(a) === flat(b);
const flat = (value: unknown) => JSON.stringify(value, (_, v) => (typeof v === 'bigint' ? `${v}n` : v));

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
export const day = (seconds: number) =>
  new Date(seconds * 1000).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' });
/** "Black backpack" becomes "Your black backpack", but "ID card" and "MacBook" keep their capitals. */
export const yours = (name: string) => `Your ${/^[A-Z][a-z]+( |$)/.test(name) ? name[0].toLowerCase() + name.slice(1) : name}`;
