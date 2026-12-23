import { useState } from 'preact/hooks';
import { go, setMe, wallet } from '../state';
import { Back } from '../ui/Bits';
import { Screen } from '../ui/Screen';
import { forget } from './Home';

export function Account({ me }: { me: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Screen>
      <Back />
      <h1 style={{ margin: '24px 0 20px' }}>Your account</h1>
      <section className="glass" data-glass="0.5" style={{ padding: '22px' }}>
        <p style={{ fontSize: '15px', marginBottom: '14px' }}>Your wallet lives on Stellar and opens with your fingerprint, face or screen lock. Veetag can't open it.</p>
        <p style={{ fontSize: '14px', overflowWrap: 'anywhere', marginBottom: '16px' }}>{me}</p>
        <div className="pair">
          <button className="button" onClick={async () => { await navigator.clipboard.writeText(me); setCopied(true); }}>{copied ? 'Copied' : 'Copy address'}</button>
          <a className="button" href={`https://stellar.expert/explorer/testnet/contract/${me}`} target="_blank" rel="noreferrer">See it on Stellar</a>
        </div>
      </section>
      <div className="stack">
        <button className="button" data-glass="0.35" onClick={async () => { await (await wallet()).kit.disconnect(); localStorage.removeItem('veetag.names'); forget(); setMe(null); go({ name: 'home' }, true); }}>Sign out</button>
        <p className="soft small">Sign back in any time with the same passkey.</p>
      </div>
    </Screen>
  );
}
