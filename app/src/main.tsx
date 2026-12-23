import { render } from 'preact';
import { useEffect, useLayoutEffect } from 'preact/hooks';
import { Account } from './screens/Account';
import { Add } from './screens/Add';
import { ChatPage } from './screens/ChatPage';
import { Chats } from './screens/Chats';
import { Found } from './screens/Found';
import { Home } from './screens/Home';
import { Lost } from './screens/Lost';
import { Money } from './screens/Money';
import { Pay } from './screens/Pay';
import { Scan } from './screens/Scan';
import { Notice } from './ui/Notice';
import { Wallpaper } from './screens/Wallpaper';
import { TagPage } from './screens/TagPage';
import { Welcome } from './screens/Welcome';
import { isTab, type Page, usePages, wallet } from './state';
import './styles.css';
import { Backdrop } from './ui/Backdrop';
import { Nav } from './ui/Nav';
import { hasCorner, Top } from './ui/Top';

function Content({ view, me }: Page) {
  if (view.name === 'finder') return <Found me={me} secret={view.secret} />;
  if (view.name === 'scan') return <Scan me={me} />; // Anyone can look for an owner.
  if (!me) return <Welcome />;
  switch (view.name) {
    case 'chats': return <Chats me={me} />;
    case 'money': return <Money me={me} />;
    case 'account': return <Account me={me} />;
    case 'add': return <Add me={me} />;
    case 'tag': return <TagPage me={me} secret={view.secret} fresh={view.fresh} />;
    case 'wallpaper': return <Wallpaper me={me} secret={view.secret} />;
    case 'lost': return <Lost me={me} secret={view.secret} />;
    case 'chat': return <ChatPage me={me} id={view.id} claim={view.claim} />;
    case 'pay': return <Pay me={me} secret={view.secret} />;
    default: return <Home me={me} />;
  }
}

function App() {
  const pages = usePages();
  const { id, view, me, top } = pages[pages.length - 1];
  // Bring the wallet in once the first screen is up and still, so nothing stutters.
  useEffect(() => {
    fetch('/api/send').catch(() => {}); // Wake the fee service.
    const load = () => wallet().then((w) => me && w.whoIsHere()).catch(console.error);
    const wait = window.setTimeout(load, 250);
    return () => clearTimeout(wait);
  }, [me]);
  useLayoutEffect(() => scrollTo(0, top), [id]); // After the backdrop has measured the gap.
  return (
    <>
      <Backdrop page={id} top={top} />
      {pages.map((page) => (
        <div
          key={page.id}
          className={`page${page.leaving ? ` out out-${page.leaving}` : page.motion ? ` in in-${page.motion}` : ''}`}
          inert={!!page.leaving}
        >
          <div style={page.leaving ? { transform: `translateY(${-page.top}px)` } : undefined}><Content {...page} /></div>
        </div>
      ))}
      <Top view={view} me={me} />
      <Notice beside={!hasCorner(view, me) ? 'nothing' : view.name === 'tag' ? 'button' : 'menu'} />
      <Nav here={view.name} hidden={!me || !(isTab(view) || view.name === 'account')} />
    </>
  );
}
// The scroll bar shows while something scrolls, then goes away.
const resting = new WeakMap<HTMLElement, number>();
addEventListener('scroll', ({ target }) => {
  const box = target === document ? document.documentElement : target as HTMLElement;
  box.dataset.moving = '';
  clearTimeout(resting.get(box));
  resting.set(box, setTimeout(() => delete box.dataset.moving, 700));
}, { capture: true, passive: true });

render(<App />, document.getElementById('root')!);
