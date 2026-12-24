// Notifications for this phone: whether they're on, and telling Veetag where to ring.
import type { Change, Where } from '../chain/index.ts';
import { Told } from '../errors.ts';
import { onKept, peek } from '../kept.ts';
import { chain, type List, loadTags } from '../things.ts';
import { watched } from '../watched.ts';
import { yours } from '../words.ts';
import type { Device } from './lock.ts';

/** `install` is an iPhone, where a site can only ring once it's on the Home Screen. */
export type Bell = 'on' | 'off' | 'blocked' | 'install' | 'no';

const HUNG = 'veetag.bell'; // The address this phone has given out.
const WHEN = 'veetag.bell.when';
const ASKED = 'veetag.bell.asked';
const NAMES = 'veetag.names'; // public/sw.js reads this.
const WEEK = 7 * 24 * 60 * 60_000;

const able = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const { changed, useChanges } = watched();

function state(): Bell {
  if (!able) return /iPhone|iPad/.test(navigator.userAgent) ? 'install' : 'no';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && localStorage.getItem(HUNG) ? 'on' : 'off';
}
export function useBell(): Bell {
  useChanges();
  return state();
}

/** This phone's address, making one if it has none. */
async function address(): Promise<Device> {
  const worker = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  let made = await worker.pushManager.getSubscription();
  if (!made) {
    const { key } = await (await fetch('/api/ring')).json();
    made = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  }
  const { endpoint, keys } = made.toJSON();
  return { url: endpoint!, key: keys!.p256dh, auth: keys!.auth };
}
function remember({ url }: Device) {
  localStorage.setItem(HUNG, url);
  localStorage.setItem(WHEN, String(Date.now()));
}
const myTags = async (me: string) => (peek<List>('tags') ?? (await loadTags(me))).tags;

/** What to call each thing in a notification. It stays on this phone. */
async function nameThings(tags: List['tags']) {
  if (state() !== 'on') return;
  const names = Object.fromEntries(tags.map(({ id, name }) => [id, { name, yours: yours(name) }]));
  await (await caches.open(NAMES)).put('/names', new Response(JSON.stringify(names)));
}
onKept((name, value) => {
  if (name === 'tags' && value) nameThings((value as List).tags).catch(console.error);
});

/**
 * Put this phone's address on everything, or take it off. The switch has already moved,
 * so nobody waits for this. One at a time, so on and then off ends up off.
 */
let hanging: Promise<unknown> = Promise.resolve();
function hangEverywhere(me: string, change: Change) {
  hanging = hanging.then(async () => (await chain()).hangAll(me, await myTags(me), change)).catch(console.error);
}

/** Called from a tap: the browser asks the person itself. */
export async function turnOn(me: string) {
  if ((await Notification.requestPermission()) !== 'granted') {
    changed();
    throw new Told('Notifications are off for Veetag. You can allow them in your browser settings.');
  }
  const device = await address().catch((error) => {
    console.error(error);
    throw new Told("This browser wouldn't turn notifications on. Try Chrome.");
  });
  remember(device);
  changed();
  myTags(me).then(nameThings).catch(console.error);
  hangEverywhere(me, { device });
}

/** `me` takes the address off everything too. Without it, only this phone stops listening. */
export async function turnOff(me?: string) {
  const url = localStorage.getItem(HUNG);
  localStorage.removeItem(HUNG);
  changed();
  if (!able) return;
  await caches.delete(NAMES);
  const worker = await navigator.serviceWorker.getRegistration();
  await (await worker?.pushManager.getSubscription())?.unsubscribe();
  if (me && url) hangEverywhere(me, { gone: url });
}

/** Browsers change a phone's address now and then, and a bell only lasts 60 days. Hang it again in good time. */
export async function keepBell(me: string) {
  if (state() !== 'on') return;
  const device = await address();
  const old = localStorage.getItem(HUNG)!;
  const moved = device.url !== old;
  const again = Date.now() - Number(localStorage.getItem(WHEN)) > WEEK;
  if (!moved && !again) return;
  remember(device);
  await (await chain()).hangAll(me, await myTags(me), { device, gone: moved ? old : undefined, again });
}

/** Hang this phone's bell on something new, if notifications are on. */
export async function hangHere(where: Where) {
  if (state() === 'on') await (await chain()).hang(where, { device: await address() });
}

// One question, asked once, right when it matters.
let offer = '';
export const offered = () => offer;
function setOffer(words: string) {
  offer = words;
  changed();
}
export const endOffer = () => setOffer('');
export function offerBell(words: string) {
  if (state() !== 'off' || localStorage.getItem(ASKED)) return;
  localStorage.setItem(ASKED, '1');
  setTimeout(() => setOffer(words), 900); // Once the page has settled.
}
