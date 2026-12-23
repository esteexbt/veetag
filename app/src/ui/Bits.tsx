import { ArrowLeft, UserRound } from 'lucide-preact';
import type { ComponentChildren } from 'preact';
import { CANCELLED, depth, go, goBack } from '../state';
import { Logo } from './Logo';

const thin = { size: 20, strokeWidth: 1.6 };

export const Bar = ({ account = false }: { account?: boolean }) => (
  <header className="bar">
    {!account && depth() > 0 && (
      <button className="round" data-glass="0.12" aria-label="Back" onClick={goBack}><ArrowLeft {...thin} /></button>
    )}
    <Logo />
    {account && (
      <button className="round" data-glass="0.12" aria-label="Your account" onClick={() => go({ name: 'account' })}>
        <UserRound {...thin} />
      </button>
    )}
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

export const Problem = ({ children }: { children?: string }) =>
  children ? <p className={`problem${children === CANCELLED ? ' calm' : ''}`} role="alert">{children}</p> : null;
