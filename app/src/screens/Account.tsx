import { Bell, BellOff, Check, ChevronRight, Copy, ExternalLink, LogOut } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { forgetAll } from '../kept.ts';
import { setMe } from '../nav.ts';
import { useDo } from '../problems.ts';
import { type Bell as BellState, turnOff, turnOn, useBell } from '../ring/bell.ts';
import { chain } from '../things.ts';
import { Ask } from '../ui/Ask.tsx';
import { PrivacyLink, Problem, TermsLink } from '../ui/Bits.tsx';
import { Button } from '../ui/Button.tsx';
import { beside, thin } from '../ui/icons.ts';
import { Screen } from '../ui/Screen.tsx';
import { Gap } from '../ui/Top.tsx';
import { forgetSeen } from '../unread.ts';

const bellWords: Record<BellState, string> = {
  on: 'On. Tap to turn them off',
  off: "Off. Tap to know when it's found",
  blocked: 'Blocked. Allow them in your browser settings',
  install: 'Add Veetag to your Home Screen first',
  no: "This browser can't show them",
};

async function leave() {
  await turnOff().catch(console.error); // Signing out matters more than this.
  await (await chain()).signOut();
  forgetAll();
  forgetSeen();
  setMe(null);
}

export function Account({ me }: { me: string }) {
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const leaving = useDo();
  const ringing = useDo(); // Each row says what it is doing itself.
  const bell = useBell();
  const canRing = bell === 'on' || bell === 'off';
  const toggle = () =>
    ringing.run(
      () => (bell === 'on' ? turnOff(me) : turnOn(me)),
      bell === 'on' ? 'Turning off…' : 'Turning on. Keep this open',
    );
  const copy = () =>
    navigator.clipboard.writeText(me).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }, console.error);
  return (
    <Screen>
      <Gap />
      <h1>Your account</h1>
      <section className="glass rows" data-glass="0.64">
        <Button className="row" onClick={copy}>
          <span className="round">{copied ? <Check {...thin} /> : <Copy {...thin} />}</span>
          <span>
            <b>{copied ? 'Copied' : 'Copy my address'}</b>
            <small>
              {me.slice(0, 6)}…{me.slice(-6)}
            </small>
          </span>
        </Button>
        <Button className="row" onClick={toggle} disabled={!!ringing.busy || !canRing}>
          <span className="round">{bell === 'on' ? <Bell {...thin} /> : <BellOff {...thin} />}</span>
          <span>
            <b>Notifications</b>
            <small>{ringing.busy || bellWords[bell]}</small>
          </span>
        </Button>
        <a
          className="row"
          href={`https://stellar.expert/explorer/testnet/contract/${me}`}
          target="_blank"
          rel="noreferrer"
        >
          <span className="round">
            <ExternalLink {...thin} />
          </span>
          <span>
            <b>See it on Stellar</b>
            <small>Every payment, in public</small>
          </span>
          <ChevronRight {...beside} />
        </a>
      </section>
      <p className="soft tiny under">Only your fingerprint, face or screen lock can open this wallet. Veetag can't.</p>
      <section className="glass rows" data-glass="0.64">
        <Button className="row danger" onClick={() => setAsking(true)} disabled={!!leaving.busy}>
          <span className="round">
            <LogOut {...thin} />
          </span>
          <span>
            <b>{leaving.busy || 'Sign out'}</b>
            <small>The same passkey lets you back in</small>
          </span>
        </Button>
      </section>
      <p className="soft tiny under">
        Our <TermsLink /> and <PrivacyLink />
      </p>
      <Problem>{ringing.problem || leaving.problem}</Problem>
      {asking && (
        <Ask
          title="Sign out?"
          yes="Sign out"
          no="Stay"
          danger
          onNo={() => setAsking(false)}
          onYes={() => {
            setAsking(false);
            leaving.run(leave, 'Signing out…');
          }}
        >
          Your tags and money stay safe. You'll need the same passkey to get back in.
        </Ask>
      )}
      <div className="room" />
    </Screen>
  );
}
