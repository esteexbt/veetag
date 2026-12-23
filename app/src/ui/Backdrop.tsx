import { useLayoutEffect, useRef } from 'preact/hooks';
import { paintBackdrop } from './liquid.ts';

/** The light behind the whole app. Pages change on top of it, and it stays where it is. */
export function Backdrop({ page, top }: { page: number; top: number }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const before = useRef(0);
  useLayoutEffect(() => {
    let drawn = '';
    const draw = () => {
      const { clientWidth: width, clientHeight: height } = box.current!;
      const tall = Math.max(height, innerHeight) + 240; // Some to spare, for the glide below.
      if (drawn === `${width} ${tall}` || !canvas.current) return;
      drawn = `${width} ${tall}`;
      paintBackdrop(canvas.current, width, tall);
    };
    draw();
    const watch = new ResizeObserver(draw);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  // The last page was scrolled and this one isn't: glide between the two, don't jump.
  useLayoutEffect(() => {
    const gap = Math.max(-240, Math.min(240, top - before.current));
    if (gap)
      canvas.current?.animate([{ transform: `translateY(${gap}px)` }, { transform: 'none' }], {
        duration: 420,
        easing: 'cubic-bezier(.2,.8,.2,1)',
      });
  }, [page]);
  useLayoutEffect(() => {
    const keep = () => {
      before.current = scrollY;
    };
    addEventListener('scroll', keep, { passive: true });
    return () => removeEventListener('scroll', keep);
  }, []);
  return (
    <div ref={box} className="backdrop" aria-hidden="true">
      <canvas ref={canvas} />
    </div>
  );
}
