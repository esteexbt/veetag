// Notifications for this phone: whether they're on, and telling Veetag where to ring.
import type { Where } from '../chain/index.ts';
import { Told } from '../errors.ts';
import { onKept, peek } from '../kept.ts';
import { notify } from '../notice.ts';
import { explain } from '../problems.ts';
import { chain, type List, loadTags } from '../things.ts';
import { watched } from '../watched.ts';
import { yours } from '../words.ts';
import type { Device } from './lock.ts';

/** `install` is an iPhone, where a site can only ring once it's on the Home Screen. */
export type Bell = 'on' | 'off' | 'blocked' | 'install' | 'no';

const WANTED = 'veetag.bell.wanted'; // What the switch says.
const HUNG = 'veetag.bell'; // The address this phone has given out.
const WHEN = 'veetag.bell.when';
const ASKED = 'veetag.bell.asked';
const NAMES = 'veetag.names'; // public/sw.js reads this.
const WEEK = 7 * 24 * 60 * 60_000;

const able = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const { changed, useChanges } = watched();

const isHung = () => !!localStorage.getItem(HUNG);
/** What the person asked for. Making it true takes Stellar a few seconds, and they needn't wait for that. */
const isWanted = () => (localStorage.getItem(WANTED) ?? (isHung() ? 'on' : 'off')) === 'on';
function want(on: boolean) {
  localStorage.setItem(WANTED, on ? 'on' : 'off');
  changed();
}

function state(): Bell {
  if (!able) return /iPhone|iPad/.test(navigator.userAgent) ? 'install' : 'no';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && isWanted() ? 'on' : 'off';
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

/** The switch. It moves at once, and the work is done behind it. Called from a tap, so the browser may ask them. */
export async function setBell(me: string, on: boolean) {
  if (on && (await Notification.requestPermission()) !== 'granted') {
    changed();
    return notify('Notifications are off for Veetag. You can allow them in your browser settings.', 'bad');
  }
  want(on);
  clearTimeout(soon);
  soon = window.setTimeout(() => carryOut(me), SOON);
}
const SOON = 500; // Someone playing with the switch only needs the last thing they chose.
let soon = 0;
let working: Promise<void> = Promise.resolve();

/** Make what the switch says true, one change at a time. If it can't be, the switch goes back and says why. */
function carryOut(me: string) {
  working = working.then(async () => {
    const on = isWanted();
    if (on === isHung()) return;
    try {
      await (on ? turnOn(me) : turnOff(me));
    } catch (error) {
      if (isWanted() === on) want(!on);
      notify(explain(error), 'bad');
    }
  });
  return working;
}

async function turnOn(me: string) {
  const device = await address().catch((error) => {
    console.error(error);
    throw new Told("This browser wouldn't turn notifications on. Try Chrome.");
  });
  const { done } = await hangEverywhere(me, device);
  myTags(me).then(nameThings).catch(console.error);
  const [heard] = await Promise.all([test(device), done]);
  if (!heard) notify("Our test hasn't reached this phone. Check that your phone lets Veetag notify you.", 'bad');
}

/** Takes this phone's address off everything. */
async function turnOff(me: string) {
  const gone = localStorage.getItem(HUNG)!;
  await stopListening();
  const { bellsOf, hang } = await chain();
  await hang(me, await bellsOf(me, await myTags(me)), { gone });
}

/** Only this phone stops: nothing that arrives is shown. For signing out, too. */
export async function stopListening() {
  for (const slot of [WANTED, HUNG, WHEN]) localStorage.removeItem(slot);
  changed();
  if (!able) return;
  await caches.delete(NAMES);
  const registration = await navigator.serviceWorker.getRegistration();
  await (await registration?.pushManager.getSubscription())?.unsubscribe();
}

let checked = 0;
/** Look over every bell, and hang what is missing. Whatever went wrong before, this puts it right. */
export async function keepBell(me: string) {
  if (!isWanted() && isHung()) return carryOut(me); // They closed Veetag before it was off everywhere.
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
