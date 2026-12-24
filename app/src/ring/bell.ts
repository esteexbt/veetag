// Notifications for this phone: whether they're on, and telling Veetag where to ring.
import type { Where } from '../chain/index.ts';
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

/** The worker that shows notifications, once its newest version is running. */
async function worker(): Promise<ServiceWorkerRegistration> {
  const registration = await navigator.serviceWorker.register('/sw.js');
  await registration.update().catch(console.error); // Offline is fine if there is one already.
  const fresh = registration.installing ?? registration.waiting;
  if (fresh)
    await new Promise<void>((done) => {
      const look = () => /activated|redundant/.test(fresh.state) && done();
      fresh.addEventListener('statechange', look);
      look();
    });
  await navigator.serviceWorker.ready;
  return registration;
}

/** This phone's address, making one if it has none. */
async function address(): Promise<Device> {
  const { pushManager } = await worker();
  let made = await pushManager.getSubscription();
  if (!made) {
    const { key } = await (await fetch('/api/ring')).json();
    made = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  }
  const { endpoint, keys } = made.toJSON();
  return { url: endpoint!, key: keys!.p256dh, auth: keys!.auth };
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

/** Put this phone's address everywhere it is missing. Only then is it called on. */
async function hangEverywhere(me: string, device: Device) {
  const old = localStorage.getItem(HUNG);
  // Bells only last 60 days, so write them again every week. And always after switching on:
  // part of Stellar may still show what was there before they switched off.
  const again = !old || Date.now() - Number(localStorage.getItem(WHEN)) > WEEK;
  const { bellsOf, hang } = await chain();
  const gone = old && old !== device.url ? old : undefined; // Browsers change a phone's address now and then.
  const { done } = await hang(me, await bellsOf(me, await myTags(me)), { device, gone, again });
  localStorage.setItem(HUNG, device.url);
  if (again) localStorage.setItem(WHEN, String(Date.now()));
  changed();
  return { done };
}

/** Rings this very phone, all the way round, and waits to hear it. */
async function test(device: Device): Promise<boolean> {
  const heard = new Promise<boolean>((done) => {
    const hear = ({ data }: MessageEvent) => {
      if (!data.test) return;
      navigator.serviceWorker.removeEventListener('message', hear);
      done(true);
    };
    navigator.serviceWorker.addEventListener('message', hear);
    setTimeout(() => done(false), 15_000);
  });
  return (await (await chain()).ringDevice(device, { kind: 'test' })) && heard;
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
  const { done } = await hangEverywhere(me, device);
  myTags(me).then(nameThings).catch(console.error);
  const [heard] = await Promise.all([test(device), done]);
  if (!heard)
    throw new Told("They're on, but our test hasn't reached this phone. Check that your phone lets Veetag notify you.");
}

/** `me` takes the address off everything too. Without it, only this phone stops listening. */
export async function turnOff(me?: string) {
  const url = localStorage.getItem(HUNG);
  localStorage.removeItem(HUNG);
  localStorage.removeItem(WHEN);
  changed();
  if (!able) return;
  await caches.delete(NAMES);
  const registration = await navigator.serviceWorker.getRegistration();
  await (await registration?.pushManager.getSubscription())?.unsubscribe();
  if (!me || !url) return;
  const { bellsOf, hang } = await chain();
  await hang(me, await bellsOf(me, await myTags(me)), { gone: url });
}

let checked = 0;
/** Look over every bell, and hang what is missing. Whatever went wrong before, this puts it right. */
export async function keepBell(me: string) {
  if (state() !== 'on' || Date.now() - checked < 10 * 60_000) return;
  checked = Date.now();
  try {
    const { done } = await hangEverywhere(me, await address());
    await done;
  } catch (error) {
    checked = 0; // Next time they look, try again.
    throw error;
  }
}

/** Hang this phone's bell on something new, if notifications are on. */
export async function hangHere(me: string, where: Where) {
  if (state() === 'on') await (await chain()).hang(me, [where], { device: await address() });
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
