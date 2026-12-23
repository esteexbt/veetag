import { type ComponentChildren, toChildArray, type VNode } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { Back, Bar } from './Bits';
import { Gap } from './Top';
import { paint, placeOf } from './liquid';

const wide = matchMedia('(min-width: 900px)');
const named = (part: VNode, name: string) => (part.props as { className?: string } | undefined)?.className?.split(' ')[0] === name;
const isStack = (part: VNode) => named(part, 'stack');
const isTop = (part: VNode) => part.type === 'h1' || part.type === 'header' || part.type === Bar || part.type === Gap || part.type === Back || named(part, 'phone');

/**
 * One page. On a phone everything runs down one column. On a computer the headline
 * stays on the left, the middle part scrolls by itself on the right, and the
 * buttons stay under it, always in view.
 */
export function Screen({ children, deep = false, hero = false }: { children: ComponentChildren; deep?: boolean; hero?: boolean }) {
  const screen = useRef<HTMLElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const still = useRef<HTMLCanvasElement>(null);
  const moving = useRef<HTMLCanvasElement>(null);
  const drawn = useRef('');
  const split = !deep && !hero;

  /** Draw the glass again, but only if a panel really moved. */
  const draw = () => {
    if (!screen.current || !still.current) return;
    const all = [...screen.current.querySelectorAll<HTMLElement>('[data-glass]')];
    const apart = split && wide.matches;
    const inFlow = apart ? all.filter((panel) => flow.current!.contains(panel)) : [];
    const fixed = all.filter((panel) => !inFlow.includes(panel));
    const now = [
      apart,
      screen.current.clientWidth,
      screen.current.offsetHeight,
      ...all.map((panel) => Object.values(placeOf(panel, inFlow.includes(panel) ? flow.current! : screen.current!)).join()),
    ].join(' ');
    if (now === drawn.current) return;
    drawn.current = now;
    paint(still.current, screen.current, fixed, deep);
    if (apart) paint(moving.current!, flow.current!, inFlow, false, placeOf(flow.current!, screen.current));
  };

  useLayoutEffect(draw);
  useLayoutEffect(() => {
    document.fonts.ready.then(draw); // Text can change a panel's height.
    // A panel can grow without this page knowing, like a chat getting a message.
    let next = 0;
    const soon = () => { cancelAnimationFrame(next); next = requestAnimationFrame(draw); };
    const size = new ResizeObserver(soon);
    size.observe(screen.current!);
    if (flow.current) size.observe(flow.current);
    const content = new MutationObserver(soon);
    content.observe(screen.current!, { childList: true, characterData: true, subtree: true });
    screen.current!.addEventListener('input', soon); // A growing message box.
    return () => { size.disconnect(); content.disconnect(); cancelAnimationFrame(next); };
  }, []);

  const parts = toChildArray(children) as VNode[];
  return (
    <main ref={screen} className={`screen${deep ? ' deep' : ''}${hero ? ' hero' : ''}`}>
      <canvas ref={still} aria-hidden="true" />
      {split ? (
        <>
          {parts.filter(isTop)}
          <div className="side">
            <div className="flow" ref={flow}>
              <canvas ref={moving} aria-hidden="true" />
              {parts.filter((part) => !isTop(part) && !isStack(part))}
            </div>
            {parts.filter(isStack)}
          </div>
        </>
      ) : children}
    </main>
  );
}
