import { Check } from 'lucide-preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useNotice } from '../state';

/**
 * What is still finishing behind the page. One small pill at the top: it drops in,
 * stretches to fit new words, and lifts away by itself.
 */
export function Notice() {
  const notice = useNotice();
  const last = useRef(notice);
  const words = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState(0);
  if (notice) last.current = notice;
  const { text, kind } = last.current ?? { text: '', kind: 'good' };
  useLayoutEffect(() => setWidth(words.current!.offsetWidth), [text]);
  return (
    <div className={`notice${width < 165 ? ' small' : ''}${notice ? '' : ' away'}`} role="status" style={{ width: `${width + 2}px` }}>
      <span ref={words}>
        {kind === 'busy' ? <i className="spin" /> : <i key={kind} className={kind}>{kind === 'good' ? <Check size={14} strokeWidth={3.2} /> : '!'}</i>}
        <span key={text}>{text}</span>
      </span>
    </div>
  );
}
