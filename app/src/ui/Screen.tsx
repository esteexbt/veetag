import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { paint } from './liquid';

export function Screen({ children, deep = false, hero = false }: { children: ComponentChildren; deep?: boolean; hero?: boolean }) {
  const screen = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawn = useRef('');

  /** Draw the glass again, but only if a panel really moved. */
  const draw = () => {
    if (!screen.current) return;
    const panels = [...screen.current.querySelectorAll<HTMLElement>('[data-glass]')];
    const top = screen.current.getBoundingClientRect().top;
    const now = [
      screen.current.clientWidth,
      screen.current.scrollHeight,
      ...panels.map((panel) => {
        const { left, top: y, width, height } = panel.getBoundingClientRect();
        return [left, y - top, width, height].map(Math.round).join();
      }),
    ].join(' ');
    if (now === drawn.current) return;
    drawn.current = now;
    paint(canvas.current!, screen.current, deep);
  };

  useLayoutEffect(draw);
  useLayoutEffect(() => {
    document.fonts.ready.then(draw); // Text can change a panel's height.
    // A panel can grow without this page knowing, like a chat getting a message.
    let next = 0;
    const soon = () => { cancelAnimationFrame(next); next = requestAnimationFrame(draw); };
    const size = new ResizeObserver(soon);
    size.observe(screen.current!);
    const content = new MutationObserver(soon);
    content.observe(screen.current!, { childList: true, characterData: true, subtree: true });
    screen.current!.addEventListener('input', soon); // A growing message box.
    screen.current!.addEventListener('transitionend', soon); // A button let go.
    return () => { size.disconnect(); content.disconnect(); cancelAnimationFrame(next); };
  }, []);

  return (
    <main ref={screen} className={`screen${deep ? ' deep' : ''}${hero ? ' hero' : ''}`}>
      <canvas ref={canvas} aria-hidden="true" />
      {children}
    </main>
  );
}
