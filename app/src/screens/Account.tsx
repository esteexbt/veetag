import { Check, ChevronRight, Copy, ExternalLink, LogOut, X } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { forgetAll, goBack, setMe, useDo, wallet } from '../state';
import { Ask } from '../ui/Ask';
import { Problem } from '../ui/Bits';
import { Logo } from '../ui/Logo';
import { Screen } from '../ui/Screen';

const thin = { size: 20, strokeWidth: 1.6 };

export function Account({ me }: { me: string }) {
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const { busy, problem, run } = useDo();
  const copy = () =>
    run('', async () => {
      await navigator.clipboard.writeText(me);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  const leave = () =>
    run('Signing out…', async () => {
      await (await wallet()).signOut();
      forgetAll();
      setMe(null);
    });
  return (
    <Screen>
      <header className="bar">
        <Logo />
        <button className="round" data-glass="0.12" aria-label="Close" onClick={goBack}><X {...thin} /></button>
      </header>
      <h1>Your account</h1>
      <section className="glass rows" data-glass="0.64">
        <button className="row" onClick={copy}>
          <span className="round">{copied ? <Check {...thin} /> : <Copy {...thin} />}</span>
          <span><b>{copied ? 'Copied' : 'Copy my address'}</b><small>{me.slice(0, 6)}…{me.slice(-6)}</small></span>
        </button>
        <a className="row" href={`https://stellar.expert/explorer/testnet/contract/${me}`} target="_blank" rel="noreferrer">
          <span className="round"><ExternalLink {...thin} /></span>
          <span><b>See it on Stellar</b><small>Every payment, in public</small></span>
          <ChevronRight size={18} strokeWidth={1.7} />
        </a>
      </section>
      <p className="soft small" style={{ margin: '16px 0' }}>Only your fingerprint, face or screen lock can open this wallet. Veetag can't.</p>
      <section className="glass rows" data-glass="0.64">
        <button className="row danger" onClick={() => setAsking(true)} disabled={!!busy}>
          <span className="round"><LogOut {...thin} /></span>
          <span><b>{busy || 'Sign out'}</b><small>The same passkey lets you back in</small></span>
        </button>
      </section>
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
