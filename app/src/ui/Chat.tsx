import { ArrowUp, Lock } from 'lucide-preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Note, Talk } from '../chain/tags';
import { ago, behind, chain, explain, now, peek, put, talkName, useLive } from '../state';
import { Problem } from './Bits';

type Which = { me: string; id: string; claim: number };
export const useTalk = ({ me, id, claim }: Which) => useLive(async () => (await chain()).talk(id, claim, me), 4000, [id, claim], talkName(id, claim)).value;

/** Private messages between the owner and one finder. Finished chats can be read, not added to. */
export function Chat({ talk, me, id, claim, owner }: Which & { talk?: Talk; owner: boolean }) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const notes = talk?.notes;
  const open = !talk || talk.open;
  const seen = useRef(0);
  // Open at the newest message, then glide down to each new one.
  useLayoutEffect(() => {
    if (notes?.length) box.current!.scrollTo({ top: box.current!.scrollHeight, behavior: seen.current ? 'smooth' : 'instant' });
    seen.current = notes?.length ?? 0;
  }, [notes?.length]);
  // It shows at once and goes out behind the page, so people can keep typing.
  const send = async () => {
    const message = text.trim();
    const slot = talkName(id, claim);
    const before = peek<Talk>(slot);
    if (!message || !before) return;
    const note: Note = { fromOwner: owner, at: now(), text: message, sending: true };
    put(slot, { ...before, notes: [...before.notes, note] });
    setText('');
    setProblem('');
    const failed = (error: unknown) => {
      const still = peek<Talk>(slot)!;
      put(slot, { ...still, notes: still.notes.filter((one) => one !== note) });
      setText((typed) => typed || message);
      setProblem(explain(error));
      return true;
    };
    try {
      const { done } = await (await chain()).say(id, claim, me, message);
      behind(done, failed);
    } catch (error) {
      failed(error);
    }
  };
  return (
    <>
      <p className="private"><Lock size={13} strokeWidth={2} /> End-to-end encrypted</p>
      <div ref={box} className={`chat${open ? '' : ' over-now'}`} aria-live="polite" onScroll={(e) => { e.currentTarget.toggleAttribute('data-more', e.currentTarget.scrollTop > 6); }}>
        {notes?.length === 0 && <p className="soft small">{open ? 'No messages yet. Say where you can meet.' : 'You two never wrote anything here.'}</p>}
        {notes?.map((note, i) => (
          <div key={`${note.at}${i}`} className={note.fromOwner === owner ? 'said mine' : 'said'}>
            <p className="bubble">{note.text}</p>
            {notes[i + 1]?.fromOwner !== note.fromOwner && <small>{note.sending ? 'Sending…' : ago(note.at)}</small>}
          </div>
        ))}
      </div>
      <Problem>{problem}</Problem>
      {open && (
        <form className="write" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <textarea rows={1} maxLength={220} value={text} placeholder="Write a message" aria-label="Message" onInput={(e) => setText(e.currentTarget.value)} />
          <button className="round" aria-label="Send" disabled={!text.trim() || !talk}><ArrowUp size={20} strokeWidth={1.8} /></button>
        </form>
      )}
    </>
  );
}

/** A chat inside another page. */
export function LiveChat(which: Which & { owner: boolean }) {
  return <Chat {...which} talk={useTalk(which)} />;
}
