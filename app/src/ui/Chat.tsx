import { ArrowUp, Lock } from 'lucide-preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Note, Talk } from '../chain/index.ts';
import { useLive } from '../live.ts';
import { post, postAgain, usePost, warmUp, withPost } from '../post.ts';
import { chain, talkName } from '../things.ts';
import { saw } from '../unread.ts';
import { ago } from '../words.ts';
import { Button } from './Button.tsx';
import { thin } from './icons.ts';

type Which = { me: string; id: string; claim: number };
/** A chat, kept fresh, with every message that is still on its way in it. */
export function useTalk({ me, id, claim }: Which): Talk | undefined {
  usePost();
  const { value } = useLive(async () => (await chain()).talk(id, claim, me), 2000, [id, claim], talkName(id, claim));
  return withPost({ id, claim }, value, value?.finder !== me);
}

const GLIDE = { duration: 380, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' };
const NEAR = 40; // This close to the end counts as looking at the newest message.

/**
 * Stays on the newest message as the card grows, the keyboard opens or another one
 * arrives. Older ones glide up to make room. Someone reading back is left alone.
 */
function useNewest(notes: Note[] | undefined, owner: boolean) {
  const box = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  const was = useRef(0); // Where the list was scrolled to before.
  useLayoutEffect(() => {
    const list = box.current!;
    if (notes?.at(-1)?.fromOwner === owner) atEnd.current = true; // They just wrote something.
    const from = list.scrollTop;
    if (atEnd.current) list.scrollTop = list.scrollHeight;
    const moved = list.scrollTop - from;
    if (!from || moved <= 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const said of [...list.children].slice(0, -1))
      said.animate([{ translate: `0 ${moved}px` }, { translate: 'none' }], GLIDE);
  }, [notes?.length]);
  useEffect(() => {
    const list = box.current!;
    const size = new ResizeObserver(() => {
      if (atEnd.current) list.scrollTop = list.scrollHeight;
    });
    size.observe(list);
    return () => size.disconnect();
  }, []);
  const onScroll = () => {
    const list = box.current;
    if (!list) return; // The last bit of a scroll can come after the chat has closed.
    list.toggleAttribute('data-more', list.scrollTop > 6);
    // Only moving up means they are reading back. Messages gliding in change the list's length too.
    if (list.scrollHeight - list.clientHeight - list.scrollTop < NEAR) atEnd.current = true;
    else if (list.scrollTop < was.current) atEnd.current = false;
    was.current = list.scrollTop;
  };
  return { box, onScroll };
}

/** With the keyboard open, the page gets shorter instead of sliding away under it. */
function useShorterPage() {
  useEffect(() => {
    const view = document.querySelector<HTMLMetaElement>('meta[name=viewport]')!;
    const before = view.content;
    view.content = `${before}, interactive-widget=resizes-content`;
    return () => {
      view.content = before;
    };
  }, []);
}

/** The box to write in. */
function Write({ ready, onSend }: { ready: boolean; onSend: (text: string) => void }) {
  const [text, setText] = useState('');
  const submit = () => {
    const message = text.trim();
    if (!message || !ready) return;
    setText('');
    onSend(message);
  };
  // With a real keyboard, Enter sends and Shift+Enter starts a new line. Not while picking
  // a word in Chinese or Japanese.
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || !matchMedia('(pointer: fine)').matches) return;
    event.preventDefault();
    submit();
  };
  return (
    <form
      className="write"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <textarea
        rows={1}
        maxLength={220}
        value={text}
        placeholder="Write a message"
        aria-label="Message"
        onInput={(event) => setText(event.currentTarget.value)}
        onKeyDown={onKeyDown}
      />
      <Button className="round" aria-label="Send" onClick={submit} disabled={!text.trim() || !ready}>
        <ArrowUp {...thin} />
      </Button>
    </form>
  );
}

/** The small line under a message: when, or how it is getting on. */
function Below({ note, last, again }: { note: Note; last: boolean; again: () => void }) {
  if (note.state === 'failed')
    return (
      <Button className="again" onClick={again}>
        Not sent. Tap to try again
      </Button>
    );
  return last && <small>{note.state ? 'Sending…' : ago(note.at)}</small>;
}

/** Private messages between the owner and one finder. Finished chats can be read, not added to. */
export function Chat({ talk, owner, ...which }: Which & { talk?: Talk; owner: boolean }) {
  const notes = talk?.notes;
  const open = !talk || talk.open;
  const { box, onScroll } = useNewest(notes, owner);
  useShorterPage();
  const old = useRef<number | undefined>(undefined); // How many were here when the chat opened. Only later ones pop in.
  if (notes) old.current ??= notes.length;
  const newest = notes?.filter(({ fromOwner }) => fromOwner !== owner).at(-1)?.at;
  useEffect(() => {
    if (!newest) return;
    const look = () => document.hidden || saw(which.id, which.claim, newest);
    look();
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [newest]);
  useEffect(() => {
    if (open) warmUp(which, which.me).catch(console.error);
  }, [which.id, which.claim, open]);
  return (
    <>
      <p className="private">
        <Lock size={13} strokeWidth={2} /> End-to-end encrypted
      </p>
      <div ref={box} className={`chat${open ? '' : ' over-now'}`} aria-live="polite" onScroll={onScroll}>
        {notes?.length === 0 && (
          <p className="soft small">
            {open ? 'No messages yet. Say where you can meet.' : 'You two never wrote anything here.'}
          </p>
        )}
        {notes?.map((note, i) => {
          const mine = note.fromOwner === owner;
          const last = notes[i + 1]?.fromOwner !== note.fromOwner; // The last one before the other side speaks.
          return (
            <div
              key={note.key || `${note.at}${i}`}
              className={`said${mine ? ' mine' : ''}${i >= old.current! ? ' new' : ''}`}
            >
              <p className="bubble">{note.text}</p>
              <Below note={note} last={last} again={() => postAgain({ id: which.id, claim: which.claim }, which.me)} />
            </div>
          );
        })}
      </div>
      {open && <Write ready={!!talk} onSend={(text) => post({ id: which.id, claim: which.claim }, which.me, text)} />}
    </>
  );
}

/** A chat inside another page. */
export const LiveChat = (which: Which & { owner: boolean }) => <Chat {...which} talk={useTalk(which)} />;
