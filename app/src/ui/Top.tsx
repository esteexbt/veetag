import { UserRound, X } from 'lucide-preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { go, goBack, goHome, isTab, type View } from '../state';
import { Logo } from './Logo';
import { paint, placeOf } from './liquid';

/**
 * The logo and the button across from it. There is one of each for the whole app, so
 * they never blink or move when the page changes. The button only turns its picture:
 * a person to open the account, a cross to close what is open.
 */
export function Top({ view, me }: { view: View; me: string | null }) {
  const spot = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const open = view.name === 'account' || view.name === 'tag';
  const inside = !!me && (isTab(view) || open);
  const shown = inside || (!me && view.name !== 'finder');
  useLayoutEffect(() => {
    const draw = () => canvas.current && paint(canvas.current, spot.current!, [button.current!], false, placeOf(spot.current!, document.getElementById('root')!));
    draw();
    addEventListener('resize', draw);
    return () => removeEventListener('resize', draw);
  }, []);
  const press = () => (view.name === 'tag' ? goHome() : view.name === 'account' ? goBack() : go({ name: 'account' }));
  return (
    <header className={`top${shown ? '' : ' away'}`} inert={!shown}>
      <Logo />
      <span ref={spot} className={`corner${inside ? '' : ' away'}`} inert={!inside}>
        <canvas ref={canvas} aria-hidden="true" />
        <button ref={button} className={`round${open ? ' open' : ''}`} data-glass="0.12" aria-label={open ? 'Close' : 'Your account'} onClick={press}>
          <UserRound size={20} strokeWidth={1.6} />
          <X size={20} strokeWidth={1.6} />
        </button>
      </span>
    </header>
  );
}

/** Keeps the header's place on a page. */
export const Gap = () => <div className="bar" />;
