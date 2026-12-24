// The one line at the top that says what is finishing behind the page.
import { useEffect, useState } from 'preact/hooks';
import { feel } from './feel.ts';

export type Notice = { text: string; kind: 'busy' | 'good' | 'bad' } | null;

let show: (notice: Notice) => void = () => {};
export function notify(text: string, kind: 'busy' | 'good' | 'bad') {
  show({ text, kind });
  if (kind !== 'busy') feel(kind);
}
export const endNotice = () => show(null);

/** Long enough to read, and bad news stays longer. */
const timeFor = ({ kind, text }: { kind: string; text: string }) =>
  kind === 'bad' ? 6000 : text.length > 24 ? 4000 : 1500;

export function useNotice(): Notice {
  const [notice, setNotice] = useState<Notice>(null);
  useEffect(() => {
    let timer = 0;
    show = (next) => {
      clearTimeout(timer);
      setNotice(next);
      if (next && next.kind !== 'busy') timer = window.setTimeout(() => setNotice(null), timeFor(next));
    };
  }, []);
  return notice;
}
