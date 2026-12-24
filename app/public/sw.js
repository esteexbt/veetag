// Shows notifications when Veetag is closed. That is all it does: it never touches
// the pages, the wallet or anything on its way to Stellar.
const names = async (id) => (await (await (await caches.open('veetag.names')).match('/names'))?.json())?.[id];

/** What to say. Names never leave this phone, so it looks them up here. */
async function words({ kind, id, text }) {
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
      'Your reward is still locked for the next person who finds it.',
    ];
  // The page checks Stellar before it says Paid. A notification can't, so it doesn't.
  if (kind === 'paid') return ['News about your reward', 'Open Veetag and check it says Paid before you hand it over.'];
}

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
      const said = await words(news);
      if (!said) return;
      const open = await clients.matchAll({ type: 'window', includeUncontrolled: true });
      const looking = open.find((page) => page.visibilityState === 'visible');
      if (looking) return looking.postMessage({ news, title: said[0] });
      await self.registration.showNotification(said[0], {
        body: said[1],
        icon: '/icon-192.png',
        badge: '/badge.png',
        tag: `${news.id}.${news.claim}`,
        renotify: true,
        data: { id: news.id, claim: news.claim },
      });
    })(),
  ),
);

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const { id, claim } = event.notification.data ?? {};
      const [page] = await clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (!page) return clients.openWindow(id ? `/#chat=${id}.${claim}` : '/');
      await page.focus();
      if (id) page.postMessage({ open: { id, claim } });
    })(),
  );
});
