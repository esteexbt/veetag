import { ArrowLeft } from 'lucide-preact';
import type { ComponentChildren } from 'preact';
import { CANCELLED, depth, goBack } from '../state';
import { Logo } from './Logo';

const thin = { size: 20, strokeWidth: 1.6 };

/** The header for someone who came from a sticker. Everyone else has the one in Top. */
export const Bar = () => (
  <header className="bar">
    {depth() > 0 && (
      <button className="round" data-glass="0.12" aria-label="Back" onClick={goBack}><ArrowLeft {...thin} /></button>
    )}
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

export const Problem = ({ children }: { children?: string }) =>
  children ? <p className={`problem${children === CANCELLED ? ' calm' : ''}`} role="alert">{children}</p> : null;
