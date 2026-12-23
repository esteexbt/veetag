import { ArrowLeft, House } from 'lucide-preact';
import type { ComponentChildren } from 'preact';
import { CANCELLED, depth, go, goBack, goHome, scanned } from '../state';
import { Logo } from './Logo';

const thin = { size: 20, strokeWidth: 1.6 };

/** The header for someone who came from a sticker. Everyone else has the one in Top. `home` once they have an account to go home to. */
export const Bar = ({ home }: { home: boolean }) => (
  <header className="bar">
    {scanned()
      ? home && <button className="round" data-glass="0.12" aria-label="Home" onClick={() => goHome()}><House {...thin} /></button>
      : depth() > 0 && <button className="round" data-glass="0.12" aria-label="Back" onClick={goBack}><ArrowLeft {...thin} /></button>}
    <Logo />
  </header>
);

/** Goes back a step, or home when the page was opened straight from a link. */
export const Back = ({ children }: { children?: ComponentChildren }) => (
  <header className="bar">
    <button
      className="round"
      data-glass="0.12"
      aria-label="Back"
      onClick={goBack}
    >
      <ArrowLeft {...thin} />
    </button>
    {children}
  </header>
);

/** The main button. Shows what is happening while it happens. */
export function Main({ busy, onClick, children, disabled }: { busy?: string; onClick: () => void; children: ComponentChildren; disabled?: boolean }) {
  return (
    <button className="button main" onClick={onClick} disabled={!!busy || disabled} aria-live="polite">
      {busy ? <><span className="spin" /> {busy}</> : children}
    </button>
  );
}

/** Links to both pages, for the moment someone makes an account and for the account page. */
export const Terms = () => <button className="inline" onClick={() => go({ name: 'terms' })}>terms</button>;
export const Privacy = () => <button className="inline" onClick={() => go({ name: 'privacy' })}>privacy policy</button>;

export const Problem = ({ children }: { children?: string }) =>
  children ? <p className={`problem${children === CANCELLED ? ' calm' : ''}`} role="alert">{children}</p> : null;
