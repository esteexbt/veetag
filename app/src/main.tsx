import { render } from 'preact';
import { useEffect } from 'preact/hooks';
import { Account } from './screens/Account';
import { Add } from './screens/Add';
import { ChatPage } from './screens/ChatPage';
import { Found } from './screens/Found';
import { Home } from './screens/Home';
import { Lost } from './screens/Lost';
import { Money } from './screens/Money';
import { Pay } from './screens/Pay';
import { Scan } from './screens/Scan';
import { TagPage } from './screens/TagPage';
import { Welcome } from './screens/Welcome';
import { useMe, useView, wallet } from './state';
import './styles.css';

function App() {
  const view = useView();
  const me = useMe();
  // Bring the wallet back quietly, so the first tap is quick.
  useEffect(() => { wallet().then(async (w) => { if (me && !w.kit.isConnected) await w.whoIsHere(); }).catch(console.error); }, [me]);
  if (view.name === 'finder') return <Found key={view.secret} me={me} secret={view.secret} />;
  if (view.name === 'scan') return <Scan />;
  if (!me) return <Welcome />;
  switch (view.name) {
    case 'add': return <Add me={me} />;
    case 'tag': return <TagPage me={me} secret={view.secret} fresh={view.fresh} />;
    case 'lost': return <Lost me={me} secret={view.secret} />;
    case 'chat': return <ChatPage me={me} secret={view.secret} />;
    case 'pay': return <Pay me={me} secret={view.secret} />;
    case 'money': return <Money me={me} />;
    case 'account': return <Account me={me} />;
    default: return <Home me={me} />;
  }
}
render(<App />, document.getElementById('root')!);
