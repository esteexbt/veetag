import { type ComponentChildren, toChildArray, type VNode } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { Back, Bar } from './Bits';
import { Gap } from './Top';
import { paint, placeOf } from './liquid';

const wide = matchMedia('(min-width: 900px)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const LENGTH = 420;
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
  const drawn = useRef(['', '']);
  const split = !deep && !hero;

  /** Draw the glass again, but only if a panel really moved. */
  const draw = () => {
    if (!screen.current || !still.current) return;
    const all = [...screen.current.querySelectorAll<HTMLElement>('[data-glass]')];
    const apart = split && wide.matches;
    const inFlow = apart ? all.filter((panel) => flow.current!.contains(panel)) : [];
    const fixed = all.filter((panel) => !inFlow.includes(panel));
    const { clientWidth, offsetHeight } = screen.current;
    const places = (panels: HTMLElement[], inside: HTMLElement) => panels.map((panel) => Object.values(placeOf(panel, inside)).join()).join(' ');
    // Two layers, each painted only when something in it moved.
    const first = [apart, clientWidth, offsetHeight, places(fixed, screen.current)].join(' ');
    if (first !== drawn.current[0]) paint(still.current, screen.current, fixed, deep);
    const second = apart ? [clientWidth, offsetHeight, places(inFlow, flow.current!)].join(' ') : '';
    if (apart && second !== drawn.current[1]) paint(moving.current!, flow.current!, inFlow, false, placeOf(flow.current!, screen.current));
    drawn.current = [first, second];
  };

  /**
   * When what is in a card changes, the card grows or shrinks to fit instead of
   * jumping. The glass is a painting, so it is painted again on every frame until
   * the card arrives.
   */
  const cards = useRef(new Map<HTMLElement, { height: number; width: number; move?: Animation; foot?: Animation; from: number }>());
  const frame = useRef(0);
  const follow = () => {
    cancelAnimationFrame(frame.current);
    draw();
    if ([...cards.current.values()].some(({ move }) => move)) frame.current = requestAnimationFrame(follow);
  };
  const fit = () => {
    if (!screen.current) return;
    const here = [...screen.current.querySelectorAll<HTMLElement>('section.glass')];
    for (const card of cards.current.keys()) if (!here.includes(card)) cards.current.delete(card);
    for (const card of here) {
      const was = cards.current.get(card);
      const seen = card.offsetHeight; // What is on screen now, even halfway through a move.
      const time = was?.move?.currentTime ?? 0;
      was?.move?.cancel();
      was?.foot?.cancel();
      const height = card.offsetHeight; // What it wants to be.
      const width = card.offsetWidth;
      const same = was?.move && was.height === height;
      const from = same ? was.from : was?.move ? seen : was?.height ?? height;
      const now: { height: number; width: number; move?: Animation; foot?: Animation; from: number } = { height, width, from };
      cards.current.set(card, now);
      if (!was || was.width !== width || Math.abs(from - height) < 4 || calm.matches) continue;
      const how = { duration: LENGTH, easing: getComputedStyle(card).getPropertyValue('--settle').trim() || 'ease-out' };
      const move = card.animate([{ height: `${from}px`, overflow: 'clip' }, { height: `${height}px`, overflow: 'clip' }], how);
      // The last thing in a card, nearly always its buttons, rides on the bottom edge.
      // Left alone it would be cut in half on the way. A chat's messages give way instead.
      if (card.childElementCount > 1 && !card.querySelector('.chat'))
        now.foot = card.lastElementChild!.animate([{ transform: `translateY(${from - height}px)`, position: 'relative', zIndex: 1 }, { transform: 'none', position: 'relative', zIndex: 1 }], how);
      if (same) for (const part of [move, now.foot]) if (part) part.currentTime = time;
      now.move = move;
      move.onfinish = () => { now.move = undefined; fit(); }; // Something may have loaded on the way.
    }
    follow();
  };

  useLayoutEffect(fit);
  useLayoutEffect(() => {
    document.fonts.ready.then(draw); // Text can change a panel's height.
    // A panel can grow without this page knowing, like a chat getting a message.
    // All of these run before the next picture is shown. A frame later, the new size
    // would flash up before the card starts moving to it.
    const size = new ResizeObserver(() => { if (![...cards.current.values()].some(({ move }) => move)) fit(); });
    size.observe(screen.current!);
    if (flow.current) size.observe(flow.current);
    const content = new MutationObserver(fit);
    content.observe(screen.current!, { childList: true, characterData: true, subtree: true });
    screen.current!.addEventListener('input', fit); // A growing message box.
    return () => { size.disconnect(); content.disconnect(); cancelAnimationFrame(frame.current); };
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
