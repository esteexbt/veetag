// Where the person is in the app, and how one page gives way to the next.
import { useEffect, useState } from 'preact/hooks';

/** Pages anyone can open, signed in or not. Each has its own address: /scan, /terms and so on. */
const openPages = ['scan', 'stickers', 'try', 'privacy', 'terms'] as const;
type Open = (typeof openPages)[number];
export const isOpen = (view: View) => openPages.some((name) => name === view.name) || view.name === 'finder';

/** A tag made a moment ago: `new` still has to be printed, `stuck` was a blank sticker already on the thing. */
export type Fresh = 'new' | 'stuck';

export type View =
  | { name: 'home' | 'chats' | 'money' | 'account' | Open }
  | { name: 'add'; secret?: string } // `secret` is a blank sticker's own.
  | { name: 'tag'; secret: string; fresh?: Fresh }
  | { name: 'lost' | 'pay' | 'wallpaper'; secret: string }
  | { name: 'chat'; id: string; claim: number }
  | { name: 'finder'; secret: string };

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
  const [, id, claim] = /^chat=([\w-]{43})\.(\d+)$/.exec(secret) ?? []; // A tapped notification, like the next one.
  if (id) return { name: 'chat', id, claim: Number(claim) };
  if (secret === 'money') return { name: 'money' };
  return { name: openPages.find((name) => location.pathname === `/${name}`) ?? 'home' };
}
const HOME: Place = { view: { name: 'home' }, depth: 0 };
const landed = (): Place => {
  const view = first();
  return { view, depth: 0, scanned: view.name === 'finder' };
};
let place: Place = history.state?.view ? history.state : landed();
history.replaceState(place, '');
if (place.view.name === 'chat' && !place.depth) {
  // Home goes behind it, so back doesn't close the app.
  history.replaceState(HOME, '', '/');
  place = { ...place, depth: 1 };
  history.pushState(place, '');
}

let show: (view: View, motion: Motion) => void = () => {};
/** Runs instead of the usual move when the browser has gone back. */
let skip: (() => void) | undefined;
export const here = () => place.view;
export const depth = () => place.depth;
export const scanned = () => !!place.scanned;

/**
 * Someone who came from a sticker has no page of ours behind them, so going back would
 * close the tab, and their chat with it. Once they are part of a chat, put home behind it.
 */
export function putHomeBehind() {
  if (!place.scanned || place.depth) return;
  const here = location.href;
  history.replaceState(HOME, '', '/');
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
    place = HOME;
    history.replaceState(place, '', '/');
    show(place.view, motion);
  };
  if (!steps) return arrive();
  skip = arrive;
  history.go(-steps);
}
export const goBack = () => (place.depth ? history.back() : goHome());

/** Whoever is signed in on this phone. */
const ME = 'veetag.me';
let tell: (address: string | null) => void = () => {};
export const setMe = (address: string | null) => {
  if (address) localStorage.setItem(ME, address);
  else localStorage.removeItem(ME);
  tell(address);
};

const LENGTH = 460; // Long enough for the slowest movement in styles/motion.css.

/** How the next page comes in. `still` for no movement, and `me` when that changed too. */
type Arrival = { view: View; motion: Motion; still?: boolean; me?: string | null };

/** The page there was, on its way out, with the next one over it. */
function replace(pages: Page[], { view, motion, still, me }: Arrival, scrolled: number): Page[] {
  const old = pages.at(-1)!;
  const next = { id: old.id + 1, view, me: me === undefined ? old.me : me, top: scrolls[place.depth] ?? 0 };
  if (still) return [next];
  const leaving = { ...old, motion: undefined, leaving: motion, top: scrolled };
  return [leaving, { ...next, motion }];
}

/** The pages on screen: one, or two while one gives way to the other. */
export function usePages(): Page[] {
  const [pages, setPages] = useState<Page[]>(() => [{ id: 0, view: place.view, me: localStorage.getItem(ME), top: 0 }]);
  useEffect(() => {
    let settling = 0;
    const settle = () => setPages((now) => [{ ...now.at(-1)!, motion: undefined }]);
    const move = (arrival: Arrival) => {
      clearTimeout(settling);
      const scrolled = scrollY;
      setPages((now) => replace(now, arrival, scrolled));
      settling = window.setTimeout(settle, LENGTH);
    };
    show = (view, motion) => move({ view, motion });
    tell = (me) => {
      // Someone who scanned a tag and then signs in carries on where they were.
      if (place.view.name === 'finder') return setPages((now) => now.map((page) => ({ ...page, me })));
      if (!me) {
        place = HOME;
        history.replaceState(place, '', '/');
      }
      move({ view: place.view, motion: me ? 'push' : 'pop', me });
    };
    const back = ({ hasUAVisualTransition: still }: PopStateEvent) => {
      const instead = skip;
      skip = undefined;
      if (instead) return instead();
      const from = place;
      place = history.state?.view ? history.state : landed();
      const beside = level(from.view) && level(place.view);
      const motion = beside ? 'swap' : place.depth < from.depth ? 'pop' : 'push';
      move({ view: place.view, motion, still }); // The phone may have already played its own swipe.
    };
    addEventListener('popstate', back);
    return () => removeEventListener('popstate', back);
  }, []);
  return pages;
}
