import { ArrowUp, Lock } from 'lucide-preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Note, Talk } from '../chain/index.ts';
import { feel } from '../feel.ts';
import { peek, put } from '../kept.ts';
import { behind, later, useLive } from '../live.ts';
import { explain } from '../problems.ts';
import { chain, claims, now, talkName } from '../things.ts';
import { saw } from '../unread.ts';
import { ago } from '../words.ts';
import { Problem } from './Bits.tsx';
import { Button } from './Button.tsx';
import { thin } from './icons.ts';

type Which = { me: string; id: string; claim: number };
export const useTalk = ({ me, id, claim }: Which) =>
  useLive(async () => (await chain()).talk(id, claim, me), 4000, [id, claim], talkName(id, claim)).value;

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

/** Shows the message at once and sends it behind the page. `failed` runs if it never got there. */
async function send({ me, id, claim }: Which, owner: boolean, text: string, failed: (error: unknown) => void) {
  const slot = talkName(id, claim);
  const before = peek<Talk>(slot);
  if (!before) return;
  const note: Note = { fromOwner: owner, at: now(), text, sending: true };
  put(slot, { ...before, notes: [...before.notes, note] });
  const undo = (error: unknown) => {
    const still = peek<Talk>(slot)!;
    put(slot, { ...still, notes: still.notes.filter((one) => one !== note) });
    failed(error);
    return true;
  };
  try {
    const { nameOf, ring, say } = await chain();
    const { sent, done } = await say(id, claim, me, text);
    behind(done, { undo });
    const secret = claims().find((mine) => nameOf(mine.secret) === id)?.secret;
    // Stellar has taken it, so ring now. They may put the phone away before it's final.
    later(sent, () => ring({ id, claim }, me, { kind: 'note', text }, secret));
  } catch (error) {
    undo(error);
  }
}

/** The box to write in. */
function Write({ ready, onSend }: { ready: boolean; onSend: (text: string, back: () => void) => void }) {
  const [text, setText] = useState('');
  const submit = () => {
    const message = text.trim();
    if (!message || !ready) return;
    setText('');
    onSend(message, () => setText((typed) => typed || message));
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

/** Private messages between the owner and one finder. Finished chats can be read, not added to. */
export function Chat({ talk, owner, ...which }: Which & { talk?: Talk; owner: boolean }) {
  const [problem, setProblem] = useState('');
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
  const onSend = (text: string, back: () => void) => {
    setProblem('');
    send(which, owner, text, (error) => {
      back();
      setProblem(explain(error));
      feel('bad');
    });
  };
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
            <div key={`${note.at}${i}`} className={`said${mine ? ' mine' : ''}${i >= old.current! ? ' new' : ''}`}>
              <p className="bubble">{note.text}</p>
              {last && <small>{note.sending ? 'Sending…' : ago(note.at)}</small>}
            </div>
          );
        })}
      </div>
      <Problem>{problem}</Problem>
      {open && <Write ready={!!talk} onSend={onSend} />}
    </>
  );
}

/** A chat inside another page. */
export const LiveChat = (which: Which & { owner: boolean }) => <Chat {...which} talk={useTalk(which)} />;
