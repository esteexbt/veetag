// Every page, what moves between them, and what stays put while they do.
import { useEffect, useLayoutEffect } from 'preact/hooks';
import { lookAgain } from './live.ts';
import { go, here, isTab, type Page, usePages, type View } from './nav.ts';
import { notify } from './notice.ts';
import { type Letter, receive } from './post.ts';
import { explain } from './problems.ts';
import { endOffer, keepBell, offered, turnOn, useBell } from './ring/bell.ts';
import { Account } from './screens/Account.tsx';
import { Add } from './screens/Add.tsx';
import { ChatPage } from './screens/ChatPage.tsx';
import { Chats, useNewMessages } from './screens/Chats.tsx';
import { Found } from './screens/Found.tsx';
import { Home } from './screens/Home.tsx';
import { PrivacyPage, TermsPage } from './screens/Legal.tsx';
import { Lost } from './screens/Lost.tsx';
import { Money } from './screens/Money.tsx';
import { Pay } from './screens/Pay.tsx';
import { Scan } from './screens/Scan.tsx';
import { Stickers } from './screens/Stickers.tsx';
import { TagPage } from './screens/TagPage.tsx';
import { Try } from './screens/Try.tsx';
import { Wallpaper } from './screens/Wallpaper.tsx';
import { Welcome } from './screens/Welcome.tsx';
import { chain } from './things.ts';
import { Ask } from './ui/Ask.tsx';
import { Backdrop } from './ui/Backdrop.tsx';
import { Nav } from './ui/Nav.tsx';
import { Notice } from './ui/Notice.tsx';
import { hasCorner, Top } from './ui/Top.tsx';

/** Pages anyone can open. */
function openPage(view: View, me: string | null) {
  switch (view.name) {
    case 'finder':
      return <Found me={me} secret={view.secret} />;
    case 'scan':
      return <Scan me={me} />;
    case 'stickers':
      return <Stickers />;
    case 'try':
      return <Try me={me} />;
    case 'privacy':
      return <PrivacyPage />;
    case 'terms':
      return <TermsPage />;
  }
}

/** Pages that belong to someone. */
function ownPage(view: View, me: string) {
  switch (view.name) {
    case 'chats':
      return <Chats me={me} />;
    case 'money':
      return <Money me={me} />;
    case 'account':
      return <Account me={me} />;
    case 'add':
      return <Add me={me} blank={view.secret} />;
    case 'tag':
      return <TagPage me={me} secret={view.secret} fresh={view.fresh} />;
    case 'wallpaper':
      return <Wallpaper me={me} secret={view.secret} />;
    case 'lost':
      return <Lost me={me} secret={view.secret} />;
    case 'chat':
      return <ChatPage me={me} id={view.id} claim={view.claim} />;
    case 'pay':
      return <Pay me={me} secret={view.secret} />;
    default:
      return <Home me={me} />;
  }
}

/** One question, right after someone marks a thing lost or tells an owner they have it. */
function BellOffer({ me }: { me: string | null }) {
  useBell();
  if (!me || !offered()) return null;
  const accept = () => {
    endOffer();
    notify('Turning on…', 'busy');
    turnOn(me).then(
      () => notify('Notifications are on', 'good'),
      (error) => notify(explain(error), 'bad'),
    );
  };
  return (
    <Ask title="Want to be told?" yes="Yes, tell me" no="Not now" onNo={endOffer} onYes={accept}>
      {offered()}
    </Ask>
  );
}

/** Bring in the Stellar code once the first screen is up and still, so nothing stutters. */
function useWarmUp(me: string | null) {
  useEffect(() => {
    fetch('/api/send').catch(() => {}); // Wake the fee service.
    const warm = async () => {
      const { whoIsHere } = await chain();
      if (me) await whoIsHere();
    };
    const wait = setTimeout(() => warm().catch(console.error), 250);
    return () => clearTimeout(wait);
  }, [me]);
}

/** What the service worker says: news that arrived, or a notification someone tapped. */
type Heard = {
  title?: string;
  news?: Letter | { kind: 'reward' | 'money' };
  open?: { id: string; claim: number } | 'money';
};

/** Messages in notifications nobody has opened yet. Stellar may not have the newest one. */
async function showWhatRang(me: string) {
  const worker = await navigator.serviceWorker?.getRegistration();
  for (const { data } of (await worker?.getNotifications()) ?? []) if (data?.kind === 'note') await receive(data, me);
}

/** News while Veetag is open shows up here, not as a notification. */
function useNews(me: string | null) {
  useEffect(() => {
    if (!me) return;
    const check = () => !document.hidden && void keepBell(me).catch(console.error);
    const wait = setTimeout(check, 2500); // Once the page is up.
    document.addEventListener('visibilitychange', check);
    const hear = ({ data: { title, news, open } }: MessageEvent<Heard>) => {
      const now = here();
      const reading = (id: string) => now.name === 'chat' && now.id === id;
      if (open === 'money') go({ name: 'money' });
      else if (open && !reading(open.id)) go({ name: 'chat', ...open });
      if (news?.kind === 'note') receive(news, me).catch(console.error);
      const isOnScreen = now.name === 'finder' || (news && 'id' in news && reading(news.id));
      if (title && !isOnScreen) notify(title, 'good');
      lookAgain();
    };
    navigator.serviceWorker?.addEventListener('message', hear);
    showWhatRang(me).catch(console.error);
    return () => {
      clearTimeout(wait);
      document.removeEventListener('visibilitychange', check);
      navigator.serviceWorker?.removeEventListener('message', hear);
    };
  }, [me]);
}

const classOf = ({ leaving, motion }: Page) => {
  if (leaving) return `page out out-${leaving}`;
  return motion ? `page in in-${motion}` : 'page';
};

export function App() {
  const pages = usePages();
  const { id, view, me, top } = pages.at(-1)!;
  useWarmUp(me);
  useNews(me);
  const news = useNewMessages(me);
  useLayoutEffect(() => scrollTo(0, top), [id]); // After the backdrop has measured the gap.
  const corner = hasCorner(view, me);
  return (
    <>
      <Backdrop page={id} top={top} />
      {pages.map((page) => (
        <div key={page.id} className={classOf(page)} inert={!!page.leaving}>
          {/* A page on its way out stays where it was scrolled to. */}
          <div style={page.leaving ? { transform: `translateY(${-page.top}px)` } : undefined}>
            {openPage(page.view, page.me) ?? (page.me ? ownPage(page.view, page.me) : <Welcome />)}
          </div>
        </div>
      ))}
      <Top view={view} me={me} />
      <Notice beside={!corner ? 'nothing' : view.name === 'tag' ? 'button' : 'menu'} />
      <BellOffer me={me} />
      <Nav news={news} here={view.name} hidden={!me || !(isTab(view) || view.name === 'account')} />
    </>
  );
}
