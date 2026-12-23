import { ArrowLeft, UserRound } from 'lucide-preact';
import type { ComponentChildren } from 'preact';
import { go } from '../state';
import { Logo } from './Logo';

const thin = { size: 20, strokeWidth: 1.6 };

export const Bar = ({ account = false }: { account?: boolean }) => (
  <header className="bar">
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
      onClick={() => (history.length > 1 && history.state ? history.back() : go({ name: 'home' }, true))}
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
  children ? <p className="problem" role="alert">{children}</p> : null;
