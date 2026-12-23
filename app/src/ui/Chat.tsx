import { ArrowUp, Lock } from 'lucide-preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Note, Talk } from '../chain/tags';
import { ago, behind, chain, claims, explain, now, peek, put, talkName, useLive } from '../state';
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
  const old = useRef<number | undefined>(undefined); // How many were here when the chat opened. Only later ones pop in.
  if (notes) old.current ??= notes.length;
  const low = useRef(true); // Whether they are looking at the newest message.
  const was = useRef(0); // Where the list was scrolled to before.
  // Stay on the newest message as the card grows, the keyboard opens or another one
  // arrives. Older ones glide up to make room. Someone reading back is left alone.
  useLayoutEffect(() => {
    const list = box.current!;
    const last = notes?.at(-1);
    if (last && last.fromOwner === owner) low.current = true;
    const from = list.scrollTop;
    if (low.current) list.scrollTop = list.scrollHeight;
    const moved = list.scrollTop - from;
    if (from && moved > 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      for (const said of [...list.children].slice(0, -1)) said.animate([{ translate: `0 ${moved}px` }, { translate: 'none' }], { duration: 380, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
  }, [notes?.length]);
  useEffect(() => {
    const list = box.current!;
    const size = new ResizeObserver(() => { if (low.current) list.scrollTop = list.scrollHeight; });
    size.observe(list);
    // With the keyboard open, the page gets shorter instead of sliding away under it.
    const view = document.querySelector<HTMLMetaElement>('meta[name=viewport]')!;
    const before = view.content;
    view.content = `${before}, interactive-widget=resizes-content`;
    return () => { size.disconnect(); view.content = before; };
  }, []);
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
      const tags = await chain();
      const { done } = await tags.say(id, claim, me, message);
      behind(done, failed);
      const secret = claims().find((c) => tags.nameOf(c.secret) === id)?.secret;
      done.then(() => tags.ring(id, claim, me, { kind: 'note', text: message }, secret)).catch(console.error);
    } catch (error) {
      failed(error);
    }
  };
  return (
    <>
      <p className="private"><Lock size={13} strokeWidth={2} /> End-to-end encrypted</p>
      <div ref={box} className={`chat${open ? '' : ' over-now'}`} aria-live="polite" onScroll={({ currentTarget: list }) => {
        list.toggleAttribute('data-more', list.scrollTop > 6);
        // Only moving up means they are reading back. Messages gliding in change the list's length too.
        if (list.scrollHeight - list.clientHeight - list.scrollTop < 40) low.current = true;
        else if (list.scrollTop < was.current) low.current = false;
        was.current = list.scrollTop;
      }}>
        {notes?.length === 0 && <p className="soft small">{open ? 'No messages yet. Say where you can meet.' : 'You two never wrote anything here.'}</p>}
        {notes?.map((note, i) => (
          <div key={`${note.at}${i}`} className={`said${note.fromOwner === owner ? ' mine' : ''}${i >= old.current! ? ' new' : ''}`}>
            <p className="bubble">{note.text}</p>
            {notes[i + 1]?.fromOwner !== note.fromOwner && <small>{note.sending ? 'Sending…' : ago(note.at)}</small>}
          </div>
        ))}
      </div>
      <Problem>{problem}</Problem>
      {open && (
        <form className="write" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <textarea rows={1} maxLength={220} value={text} placeholder="Write a message" aria-label="Message" onInput={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => {
            // With a real keyboard, Enter sends and Shift+Enter starts a new line. Not while picking a word in Chinese or Japanese.
            if (e.key !== 'Enter' || e.shiftKey || e.isComposing || !matchMedia('(pointer: fine)').matches) return;
            e.preventDefault();
            send();
          }} />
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
