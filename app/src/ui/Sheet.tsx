import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

/** How to leave: it slides away first, and then `then` runs. */
export type Close = (then: () => void) => void;
type Props = { title: string; onClose: () => void; children: (close: Close) => ComponentChildren };

/** Something over the page. Up from the bottom on a phone, in the middle on a computer. Tapping outside closes it. */
export function Sheet({ title, onClose, children }: Props) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const sheet = box.current!;
    sheet.showModal();
    // On a phone, a field that takes the focus by itself brings the keyboard up before anyone has looked.
    if (matchMedia('(pointer: coarse)').matches) sheet.focus();
    const view = window.visualViewport;
    if (!view) return;
    /** Sits on top of the keyboard, not under it. */
    const lift = () => {
      const under = Math.max(0, innerHeight - view.height - view.offsetTop);
      sheet.style.setProperty('--keyboard', `${under}px`);
      sheet.classList.toggle('typing', under > 120); // Less than that is only the browser's own bar.
    };
    view.addEventListener('resize', lift);
    view.addEventListener('scroll', lift);
    return () => {
      view.removeEventListener('resize', lift);
      view.removeEventListener('scroll', lift);
    };
  }, []);
  /** Let it leave the screen before the page forgets it. */
  const close: Close = (then) => {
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
      tabIndex={-1}
      aria-labelledby="ask-title"
      onCancel={(event) => {
        event.preventDefault();
        close(onClose);
      }}
      onClick={(event) => event.target === box.current && close(onClose)}
    >
      <div>
        <h2 id="ask-title">{title}</h2>
        {children(close)}
      </div>
    </dialog>
  );
}
