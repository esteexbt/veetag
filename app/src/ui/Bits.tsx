// Small pieces that many pages share.

import { ArrowLeft, House } from 'lucide-preact';
import type { ComponentChildren } from 'preact';
import { depth, go, goBack, goHome, scanned } from '../nav.ts';
import { isCalm } from '../problems.ts';
import { Button } from './Button.tsx';
import { thin } from './icons.ts';
import { Logo } from './Logo.tsx';

const HomeButton = () => (
  <Button className="round" data-glass="0.12" aria-label="Home" onClick={() => goHome()}>
    <House {...thin} />
  </Button>
);
const BackButton = () => (
  <Button className="round" data-glass="0.12" aria-label="Back" onClick={goBack}>
    <ArrowLeft {...thin} />
  </Button>
);

/**
 * The header on the page a sticker opens. Someone who came straight from one has nothing
 * to go back to, so they get home instead, once they have an account to go home to.
 */
export const Bar = ({ home }: { home: boolean }) => (
  <header className="bar">
    {scanned() ? home && <HomeButton /> : depth() > 0 && <BackButton />}
    <Logo />
  </header>
);

/** Goes back a step, or home when the page was opened straight from a link. */
export const Back = ({ children }: { children?: ComponentChildren }) => (
  <header className="bar">
    <BackButton />
    {children}
  </header>
);

type MainProps = { busy?: string; disabled?: boolean; onClick: () => void; children: ComponentChildren };
/** The main button. Shows what is happening while it happens. */
export const Main = ({ busy, disabled, onClick, children }: MainProps) => (
  <Button className="button main" onClick={onClick} disabled={!!busy || disabled} aria-live="polite">
    {busy ? (
      <>
        <span className="spin" /> {busy}
      </>
    ) : (
      children
    )}
  </Button>
);

/** Links to both pages, for the moment someone makes an account and for the account page. */
export const TermsLink = () => (
  <Button className="inline" onClick={() => go({ name: 'terms' })}>
    terms
  </Button>
);
export const PrivacyLink = () => (
  <Button className="inline" onClick={() => go({ name: 'privacy' })}>
    privacy policy
  </Button>
);

export const Problem = ({ children }: { children?: string }) =>
  children ? (
    <p className={`problem${isCalm(children) ? ' calm' : ''}`} role="alert">
      {children}
    </p>
  ) : null;
