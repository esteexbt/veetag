// Shows notifications when Veetag is closed. That is all it does: it never touches
// the pages, the wallet or anything on its way to Stellar.
const names = async (id) => (await (await (await caches.open('veetag.names')).match('/names'))?.json())?.[id];

/** What to say. Names never leave this phone, so it looks them up here. */
async function words({ kind, id, text: said }) {
  const text = said?.replace('\u0003', ''); // The mark that means it is home, for the page. See src/said.ts.
  const mine = await names(id); // Only the owner has a name for it.
  if (kind === 'found')
    return [
      mine ? `${mine.yours} has been found` : 'Your item has been found',
      text || 'Someone has it. Say where you can meet.',
    ];
  if (kind === 'note') return [mine ? `${mine.name}: new message` : 'The owner wrote to you', text];
  if (kind === 'drop')
    return [
      `${mine?.name ?? 'Your item'}: they can't return it`,
      'Your tag still works for the next person who finds it.',
    ];
}

const NOT_SURE = ['Something about money', "We couldn't check this one. Open Veetag to see what you really have."];
/**
 * An amount of money. Someone at a handover could try to fake one of these, so it only
 * shows if our server signed it for this very phone, and that only signs what it has seen
 * land on Stellar.
 */
async function moneyWords({ kind, amount, hash, proof }) {
  const phone = await registration.pushManager.getSubscription();
  if (!phone) return NOT_SURE;
  const curve = { name: 'ECDSA', namedCurve: 'P-256' };
  const key = await crypto.subtle.importKey('raw', phone.options.applicationServerKey, curve, false, ['verify']);
  const signed = new TextEncoder().encode(`veetag ${kind} ${amount} ${hash} ${phone.endpoint}`);
  const letters = Uint8Array.from(atob(proof.replaceAll('-', '+').replaceAll('_', '/')), (one) => one.charCodeAt(0));
  if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, letters, signed))) return NOT_SURE;
  if (kind === 'reward') return [`You got a ${amount} reward`, "Thank you for returning it. It's in your Veetag."];
  return [`You got ${amount}`, "Someone sent it to you. It's in your Veetag."];
}
const isMoney = ({ kind }) => kind === 'reward' || kind === 'money';

/** An iPhone stops notifications for a site that doesn't show one every time. */
const mustShow = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Android/.test(navigator.userAgent);

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(clients.claim()));

self.addEventListener('push', (event) =>
  event.waitUntil(
    (async () => {
      const news = event.data.json();
      if (news.kind === 'test') {
        // Someone has just turned notifications on. This proves the whole way round works.
        for (const page of await clients.matchAll({ type: 'window' })) page.postMessage({ test: true });
        return self.registration.showNotification('Notifications are on', {
          body: "This is how you'll hear from Veetag.",
          icon: '/icon-192.png',
          badge: '/badge.png',
          tag: 'test',
        });
      }
      const said = await (isMoney(news) ? moneyWords(news).catch(() => NOT_SURE) : words(news));
      if (!said) return;
      const open = await clients.matchAll({ type: 'window', includeUncontrolled: true });
      const looking = open.find((page) => page.visibilityState === 'visible');
      // Every open page hears the words, so they are there when someone comes back to it.
      for (const page of open)
        page.postMessage({ news, title: page === looking && !isMoney(news) ? said[0] : undefined });
      // Money is worth a real notification even with Veetag open. A message you can already see isn't.
      if (looking && !mustShow && !isMoney(news)) return;
      await self.registration.showNotification(said[0], {
        body: said[1],
        icon: '/icon-192.png',
        badge: '/badge.png',
        tag: news.hash ?? `${news.id}.${news.claim}`,
        renotify: true,
        data: news,
      });
    })(),
  ),
);

self.addEventListener('notificationclick', (event) => {
  // Once the chat is on screen, the page puts the notification away. Until then it holds the message.
  event.waitUntil(
    (async () => {
      const { id, claim, kind } = event.notification.data ?? {};
      const isAboutMoney = isMoney({ kind });
      if (kind !== 'note') event.notification.close();
      const [page] = await clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (!page) return clients.openWindow(isAboutMoney ? '/#money' : id ? `/#chat=${id}.${claim}` : '/');
      await page.focus();
      if (isAboutMoney) page.postMessage({ open: 'money' });
      else if (id) page.postMessage({ open: { id, claim } });
    })(),
  );
});
