import { type ComponentChildren, toChildArray, type VNode } from 'preact';
import { useRef } from 'preact/hooks';
import { Back, Bar } from './Bits.tsx';
import { Gap } from './Top.tsx';
import { useGlass } from './useGlass.ts';

const named = ({ props }: VNode, name: string) =>
  (props as { className?: string } | undefined)?.className?.split(' ')[0] === name;
const isStack = (part: VNode) => named(part, 'stack');
const headers: unknown[] = ['h1', 'header', Bar, Gap, Back];
const isTop = (part: VNode) => headers.includes(part.type) || named(part, 'phone');

/** `deep` fills the page with the dark blue. `hero` keeps one column even on a computer. */
type Props = { children: ComponentChildren; deep?: boolean; hero?: boolean };

/**
 * One page. On a phone everything runs down one column. On a computer the headline
 * stays on the left, the middle part scrolls by itself on the right, and the
 * buttons stay under it, always in view.
 */
export function Screen({ children, deep = false, hero = false }: Props) {
  const layers = {
    screen: useRef<HTMLElement>(null),
    flow: useRef<HTMLDivElement>(null),
    still: useRef<HTMLCanvasElement>(null),
    moving: useRef<HTMLCanvasElement>(null),
  };
  useGlass(layers, deep);
  const parts = toChildArray(children) as VNode[];
  return (
    <main ref={layers.screen} className={`screen${deep ? ' deep' : ''}${hero ? ' hero' : ''}`}>
      <canvas ref={layers.still} aria-hidden="true" />
      {deep || hero ? (
        children
      ) : (
        <>
          {parts.filter(isTop)}
          <div className="side">
            <div className="flow" ref={layers.flow}>
              <canvas ref={layers.moving} aria-hidden="true" />
              {parts.filter((part) => !isTop(part) && !isStack(part))}
            </div>
            {parts.filter(isStack)}
          </div>
        </>
      )}
    </main>
  );
}
