import { Check } from 'lucide-preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useNotice } from '../notice.ts';

const SMALL = 40;

/**
 * What is still finishing behind the page. While it works it is only a small spinner,
 * with its own place at the end of the top row. When there is something to say it grows
 * out of that place, says it, and shrinks back. `beside` says what is
 * already there, so it sits next to that.
 */
export function Notice({ beside }: { beside: 'nothing' | 'button' | 'menu' }) {
  const notice = useNotice();
  const last = useRef(notice);
  const words = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState([SMALL, SMALL]);
  if (notice) last.current = notice;
  const { text, kind } = last.current ?? { text: '', kind: 'busy' };
  const long = !!notice && kind !== 'busy';
  useLayoutEffect(() => setSize([words.current!.offsetWidth, words.current!.offsetHeight]), [text]);
  const [width, height] = long ? size : [SMALL, SMALL];
  return (
    <div
      className={`notice by-${beside}${long ? ' long' : ''}${notice ? '' : ' away'}`}
      role="status"
      style={{ width: `${width}px`, height: `${height}px` }}
    >
      <span ref={words}>
        {kind === 'busy' ? (
          <i className="spin" />
        ) : (
          <i key={kind} className={kind}>
            {kind === 'good' ? <Check size={14} strokeWidth={3.2} /> : '!'}
          </i>
        )}
        <span key={text}>{text}</span>
      </span>
    </div>
  );
}
