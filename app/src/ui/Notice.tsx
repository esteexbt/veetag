import { Check, CircleAlert } from 'lucide-preact';
import { useRef } from 'preact/hooks';
import { useNotice } from '../state';

/** What is still finishing behind the page. Small, and gone by itself. */
export function Notice() {
  const notice = useNotice();
  const last = useRef(notice);
  if (notice) last.current = notice;
  const { text, kind } = last.current ?? { text: '', kind: 'good' };
  return (
    <div className={`notice ${kind}${text.length > 16 ? ' long' : ''}${notice ? '' : ' away'}`} role="status">
      {kind === 'busy' ? <span className="spin" /> : kind === 'good' ? <Check size={18} strokeWidth={2.2} /> : <CircleAlert size={18} strokeWidth={2} />}
      {text}
    </div>
  );
}
