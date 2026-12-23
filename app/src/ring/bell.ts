// Notifications for this phone: whether they're on, and telling Veetag where to ring.
import { useEffect, useReducer } from 'preact/hooks';
import { chain, type List, loadTags, peek, Told, yours } from '../state';
import type { Device } from './lock';

/** `install` is an iPhone, where a site can only ring once it's on the Home Screen. */
export type Bell = 'on' | 'off' | 'blocked' | 'install' | 'no';
const HUNG = 'veetag.bell'; // The address this phone has given out.
const WHEN = 'veetag.bell.when';
const hung = ({ url }: Device) => { localStorage.setItem(HUNG, url); localStorage.setItem(WHEN, String(Date.now())); };
const ASKED = 'veetag.bell.asked';
const able = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export function bell(): Bell {
  if (!able) return /iPhone|iPad/.test(navigator.userAgent) ? 'install' : 'no';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && localStorage.getItem(HUNG) ? 'on' : 'off';
}
const watching = new Set<() => void>();
const changed = () => watching.forEach((look) => look());
export function useBell(): Bell {
  const [, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { const look = () => again(0); watching.add(look); return () => { watching.delete(look); }; }, []);
  return bell();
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

/** What to call each thing in a notification. It stays on this phone. */
export async function nameThings({ tags }: List) {
  if (!able || bell() !== 'on') return;
  const names = Object.fromEntries(tags.map(({ id, name }) => [id, { name, yours: yours(name) }]));
  await (await caches.open('veetag.names')).put('/names', new Response(JSON.stringify(names)));
}

/** Called from a tap: the browser asks the person itself. */
export async function turnOn(me: string) {
  if ((await Notification.requestPermission()) !== 'granted') { changed(); throw new Told('Notifications are off for Veetag. You can allow them in your browser settings.'); }
  let device: Device;
  try {
    device = await address();
  } catch (error) {
    console.error(error);
    throw new Told("This browser wouldn't turn notifications on. Try Chrome.");
  }
  hung(device);
  changed();
  const tags = peek<List>('tags') ?? (await loadTags(me));
  await nameThings(tags);
  await (await chain()).hangAll(me, tags.tags, device);
}

export async function turnOff(me?: string) {
  const url = localStorage.getItem(HUNG);
  localStorage.removeItem(HUNG);
  changed();
  if (!able) return;
  await caches.delete('veetag.names');
  await (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())?.unsubscribe();
  if (me && url) await (await chain()).hangAll(me, (peek<List>('tags') ?? (await loadTags(me))).tags, undefined, url);
}

/** Browsers change a phone's address now and then, and a bell only lasts 60 days. Hang it again in good time. */
export async function keepBell(me: string) {
  if (bell() !== 'on') return;
  const device = await address();
  const old = localStorage.getItem(HUNG)!;
  const due = Date.now() - Number(localStorage.getItem(WHEN)) > 7 * 24 * 60 * 60_000;
  if (device.url === old && !due) return;
  hung(device);
  await (await chain()).hangAll(me, (await loadTags(me)).tags, device, device.url === old ? undefined : old, due);
}

/** Hang this phone's bell on something new, if notifications are on. */
export async function hangHere(where: { secret: string } | { id: string; claim: number }) {
  if (bell() === 'on') await (await chain()).hang(where, await address());
}

/** Ask once, right when it matters. */
let offering = '';
export const offered = () => offering;
export function offerBell(words: string) {
  if (bell() !== 'off' || localStorage.getItem(ASKED)) return;
  localStorage.setItem(ASKED, '1');
  setTimeout(() => { offering = words; changed(); }, 900); // Once the page has settled.
}
export function endOffer() { offering = ''; changed(); }
