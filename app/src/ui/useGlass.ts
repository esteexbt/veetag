// Keeps the painted glass under a page's panels, wherever they go.
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { paint, placeOf } from './liquid.ts';

/** The page, the part of it that scrolls by itself on a computer, and a canvas under each. */
export type Layers = {
  screen: RefObject<HTMLElement | null>;
  flow: RefObject<HTMLDivElement | null>;
  still: RefObject<HTMLCanvasElement | null>;
  moving: RefObject<HTMLCanvasElement | null>;
};

const wide = matchMedia('(min-width: 900px)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const LENGTH = 420;

const placesOf = (panels: HTMLElement[], inside: HTMLElement) =>
  panels.map((panel) => Object.values(placeOf(panel, inside)).join()).join(' ');

/** Gives a function that draws the glass again, but only the layers where something really moved. */
function useDraw({ screen, flow, still, moving }: Layers, deep: boolean) {
  const drawn = useRef(['', '']);
  return () => {
    const page = screen.current;
    if (!page || !still.current) return;
    const panels = [...page.querySelectorAll<HTMLElement>('[data-glass]')];
    const part = wide.matches ? flow.current : null;
    const inPart = part ? panels.filter((panel) => part.contains(panel)) : [];
    const fixed = panels.filter((panel) => !inPart.includes(panel));
    const size = `${page.clientWidth} ${page.offsetHeight}`;
    const first = `${!!part} ${size} ${placesOf(fixed, page)}`;
    const second = part ? `${size} ${placesOf(inPart, part)}` : '';
    if (first !== drawn.current[0]) paint(still.current, page, fixed, deep);
    if (part && second !== drawn.current[1]) paint(moving.current!, part, inPart, false, placeOf(part, page));
    drawn.current = [first, second];
  };
}

/** A card as it was last seen, and the move it is making, if any. */
type Card = { height: number; width: number; from: number; move?: Animation; foot?: Animation };

/**
 * When what is in a card changes, the card grows or shrinks to fit instead of jumping.
 * The glass is a painting, so it is painted again on every frame until the card arrives.
 */
function useCards({ screen }: Layers, draw: () => void) {
  const cards = useRef(new Map<HTMLElement, Card>());
  const frame = useRef(0);
  const moving = () => [...cards.current.values()].some(({ move }) => move);

  const follow = () => {
    cancelAnimationFrame(frame.current);
    draw();
    if (moving()) frame.current = requestAnimationFrame(follow);
  };

  const fitOne = (card: HTMLElement) => {
    const was = cards.current.get(card);
    const seen = card.offsetHeight; // What is on screen now, even halfway through a move.
    const time = was?.move?.currentTime ?? 0;
    was?.move?.cancel();
    was?.foot?.cancel();
    const { offsetHeight: height, offsetWidth: width } = card; // What it wants to be.
    const carryOn = was?.move && was.height === height; // Already on its way there.
    const from = carryOn ? was.from : was?.move ? seen : (was?.height ?? height);
    const now: Card = { height, width, from };
    cards.current.set(card, now);
    if (!was || was.width !== width || Math.abs(from - height) < 4 || calm.matches) return;

    const easing = getComputedStyle(card).getPropertyValue('--settle').trim() || 'ease-out';
    const how = { duration: LENGTH, easing };
    now.move = card.animate(
      [
        { height: `${from}px`, overflow: 'clip' },
        { height: `${height}px`, overflow: 'clip' },
      ],
      how,
    );
    // The last thing in a card, nearly always its buttons, rides on the bottom edge.
    // Left alone it would be cut in half on the way. A chat's messages give way instead.
    if (card.childElementCount > 1 && !card.querySelector('.chat')) {
      const over = { position: 'relative', zIndex: 1 };
      now.foot = card.lastElementChild!.animate(
        [
          { transform: `translateY(${from - height}px)`, ...over },
          { transform: 'none', ...over },
        ],
        how,
      );
    }
    if (carryOn) for (const part of [now.move, now.foot]) if (part) part.currentTime = time;
    now.move.onfinish = () => {
      now.move = undefined;
      fit(); // Something may have loaded on the way.
    };
  };

  const fit = () => {
    if (!screen.current) return;
    const here = [...screen.current.querySelectorAll<HTMLElement>('section.glass')];
    for (const card of cards.current.keys()) if (!here.includes(card)) cards.current.delete(card);
    here.forEach(fitOne);
    follow();
  };
  return { fit, moving, stop: () => cancelAnimationFrame(frame.current) };
}

export function useGlass(layers: Layers, deep: boolean) {
  const draw = useDraw(layers, deep);
  const { fit, moving, stop } = useCards(layers, draw);
  useLayoutEffect(fit);
  useLayoutEffect(() => {
    const page = layers.screen.current!;
    document.fonts.ready.then(draw); // Text can change a panel's height.
    // A panel can grow without this page knowing, like a chat getting a message.
    // All of these run before the next picture is shown. A frame later, the new size
    // would flash up before the card starts moving to it.
    const size = new ResizeObserver(() => {
      if (!moving()) fit();
    });
    size.observe(page);
    if (layers.flow.current) size.observe(layers.flow.current);
    const content = new MutationObserver(fit);
    content.observe(page, { childList: true, characterData: true, subtree: true });
    page.addEventListener('input', fit); // A growing message box.
    return () => {
      size.disconnect();
      content.disconnect();
      stop();
    };
  }, []);
}
