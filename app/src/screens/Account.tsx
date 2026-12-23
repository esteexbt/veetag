import { Bell, BellOff, Check, ChevronRight, Copy, ExternalLink, LogOut } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { forgetAll, setMe, useDo, wallet } from '../state';
import { turnOff, turnOn, useBell } from '../ring/bell';
import { Ask } from '../ui/Ask';
import { Privacy, Problem, Terms } from '../ui/Bits';
import { Screen } from '../ui/Screen';
import { Gap } from '../ui/Top';

const said = {
  on: 'On. Tap to turn them off',
  off: "Off. Tap to know when it's found",
  blocked: 'Blocked. Allow them in your browser settings',
  install: 'Add Veetag to your Home Screen first',
  no: "This browser can't show them",
};
const thin = { size: 20, strokeWidth: 1.6 };

export function Account({ me }: { me: string }) {
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const { busy, problem, run } = useDo();
  const bell = useBell();
  const toggle = () => run('One moment…', () => (bell === 'on' ? turnOff(me) : turnOn(me)));
  const copy = () =>
    run('', async () => {
      await navigator.clipboard.writeText(me);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  const leave = () =>
    run('Signing out…', async () => {
      await turnOff().catch(console.error);
      await (await wallet()).signOut();
      forgetAll();
      setMe(null);
    });
  return (
    <Screen>
      <Gap />
      <h1>Your account</h1>
      <section className="glass rows" data-glass="0.64">
        <button className="row" onClick={copy}>
          <span className="round">{copied ? <Check {...thin} /> : <Copy {...thin} />}</span>
          <span><b>{copied ? 'Copied' : 'Copy my address'}</b><small>{me.slice(0, 6)}…{me.slice(-6)}</small></span>
        </button>
        <button className="row" onClick={toggle} disabled={!!busy || (bell !== 'on' && bell !== 'off')}>
          <span className="round">{bell === 'on' ? <Bell {...thin} /> : <BellOff {...thin} />}</span>
          <span><b>Notifications</b><small>{said[bell]}</small></span>
        </button>
        <a className="row" href={`https://stellar.expert/explorer/testnet/contract/${me}`} target="_blank" rel="noreferrer">
          <span className="round"><ExternalLink {...thin} /></span>
          <span><b>See it on Stellar</b><small>Every payment, in public</small></span>
          <ChevronRight size={18} strokeWidth={1.7} />
        </a>
      </section>
      <p className="soft tiny" style={{ margin: '16px 0' }}>Only your fingerprint, face or screen lock can open this wallet. Veetag can't.</p>
      <section className="glass rows" data-glass="0.64">
        <button className="row danger" onClick={() => setAsking(true)} disabled={!!busy}>
          <span className="round"><LogOut {...thin} /></span>
          <span><b>{busy || 'Sign out'}</b><small>The same passkey lets you back in</small></span>
        </button>
      </section>
      <p className="soft tiny" style={{ marginTop: '14px' }}>Our <Terms /> and <Privacy /></p>
      <Problem>{problem}</Problem>
      {asking && (
        <Ask title="Sign out?" yes="Sign out" no="Stay" danger onNo={() => setAsking(false)} onYes={() => { setAsking(false); leave(); }}>
          Your tags and money stay safe. You'll need the same passkey to get back in.
        </Ask>
      )}
      <div className="room" />
    </Screen>
  );
}
