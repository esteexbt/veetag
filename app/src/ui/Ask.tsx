import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Button } from './Button.tsx';

/** Asks before something that's hard to take back. Tapping outside means no. */
export function Ask({
  title,
  children,
  yes,
  no = 'Cancel',
  danger = false,
  onYes,
  onNo,
}: {
  title: string;
  children: ComponentChildren;
  yes: string;
  no?: string;
  danger?: boolean;
  onYes: () => void;
  onNo: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => box.current?.showModal(), []);
  /** Let it leave the screen before the page forgets it. */
  const close = (then: () => void) => {
    box.current?.classList.add('leaving');
    setTimeout(() => {
      box.current?.close();
      then();
    }, 180);
  };
  return (
    // The keyboard's way out is Escape, which the browser turns into onCancel.
    // biome-ignore lint/a11y/useKeyWithClickEvents: see above
    <dialog
      ref={box}
      className="ask"
      aria-labelledby="ask-title"
      onCancel={(e) => {
        e.preventDefault();
        close(onNo);
      }}
      onClick={(e) => e.target === box.current && close(onNo)}
    >
      <div>
        <h2 id="ask-title">{title}</h2>
        <p>{children}</p>
        <div className="pair">
          <Button className="button" onClick={() => close(onNo)}>
            {no}
          </Button>
          <Button className={`button main${danger ? ' red' : ''}`} onClick={() => close(onYes)}>
            {yes}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
