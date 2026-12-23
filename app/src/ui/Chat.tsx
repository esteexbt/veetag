import { ArrowUp } from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ago, chain, useDo, useLive } from '../state';
import { Problem } from './Bits';

/** Private messages between the owner and the finder. */
export function Chat({ me, secret, owner }: { me: string; secret: string; owner: boolean }) {
  const { value: notes, refresh } = useLive(async () => (await chain()).messages(secret), 4000, [secret]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState('');
  const { busy, problem, run } = useDo();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ block: 'nearest' }), [notes?.length, sending]);
  const send = () => {
    const message = text.trim();
    if (!message || busy) return;
    setText('');
    setSending(message);
    run('Sending…', async () => {
      try {
        await (await chain()).say(secret, me, message);
        await refresh();
      } catch (error) {
        setText(message);
        throw error;
      } finally {
        setSending('');
      }
    });
  };
  return (
    <>
      <div className="chat" aria-live="polite">
        {notes?.length === 0 && !sending && <p className="soft small">No messages yet. Say where you can meet.</p>}
        {notes?.map((note, i) => (
          <div key={`${note.at}${i}`} className={note.fromOwner === owner ? 'said mine' : 'said'}>
            <p className="bubble">{note.text}</p>
            {notes[i + 1]?.fromOwner !== note.fromOwner && <small>{ago(note.at)}</small>}
          </div>
        ))}
        {sending && <div className="said mine"><p className="bubble">{sending}</p><small>Sending…</small></div>}
        <div ref={end} />
      </div>
      <Problem>{problem}</Problem>
      <form className="write" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <textarea rows={1} maxLength={220} value={text} placeholder="Write a message" aria-label="Message" onInput={(e) => setText(e.currentTarget.value)} />
        <button className="round" aria-label="Send" disabled={!text.trim() || !!busy}><ArrowUp size={20} strokeWidth={1.8} /></button>
      </form>
    </>
  );
}
