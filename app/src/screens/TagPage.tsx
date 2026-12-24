import { Laptop, Printer, Smartphone } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { toBytes } from '../bytes.ts';
import type { Mine } from '../chain/index.ts';
import { linkFor } from '../link.ts';
import { behind } from '../live.ts';
import { type Fresh, go, goHome } from '../nav.ts';
import { takeOff, useWorn, wear } from '../picture/pictures.ts';
import { useDo } from '../problems.ts';
import { chain, edit, useTags } from '../things.ts';
import { Ask } from '../ui/Ask.tsx';
import { Problem } from '../ui/Bits.tsx';
import { Button } from '../ui/Button.tsx';
import { beside } from '../ui/icons.ts';
import { Pick } from '../ui/Pick.tsx';
import { Screen } from '../ui/Screen.tsx';
import { A_SHEET, Sheet, Sticker } from '../ui/Tag.tsx';
import { Gap } from '../ui/Top.tsx';
import { owns, yours } from '../words.ts';

/** What to say about a tag that can't wear a picture: its sticker already exists. */
export const NO_PICTURE = "This tag's sticker is already made. Make a new tag to use a picture.";

/** It can wear its tag on its own screen, so that comes first. */
const hasScreen = ({ kind }: Mine) => kind === 'phone' || kind === 'laptop';

async function remove({ secret, id }: Mine) {
  const { sent, done } = await (await chain()).retire(secret);
  const undo = edit(secret, null);
  takeOff(id);
  goHome();
  behind(done, { undo, busy: 'Deleting…', good: 'Deleted', sent });
}

function titleFor(tag?: Mine, fresh?: Fresh): string {
  if (!tag) return 'Your tag';
  if (fresh === 'stuck') return `${yours(tag.name)} is tagged`;
  return fresh ? `${owns(yours(tag.name))} tag is ready` : tag.name;
}

function adviceFor(tag?: Mine, fresh?: Fresh): string {
  if (fresh === 'stuck') return 'Nothing to print. If you ever lose it, open Veetag and tap "I lost it".';
  if (tag && hasScreen(tag)) return 'Put it on the lock screen, or print it 5 cm wide.';
  return 'Prints 5 cm wide. Stick it where a stranger would look first.';
}

/** Print it, or put it on a lock screen. The likelier one is the main button. */
function Uses({ tag, secret }: { tag?: Mine; secret: string }) {
  // Only for things with a screen. An ID card's tag on a phone would point a finder at the wrong thing.
  const wallpaper = tag && (hasScreen(tag) || tag.kind === 'other');
  const first = !!tag && hasScreen(tag);
  const look = (main: boolean) => (main ? { className: 'button main' } : { className: 'button', 'data-glass': '0.35' });
  const Icon = tag?.kind === 'laptop' ? Laptop : Smartphone;
  return (
    <div className="pair tall">
      {wallpaper && (
        <Button {...look(first)} onClick={() => go({ name: 'wallpaper', secret })}>
          <Icon {...beside} /> Wallpaper
        </Button>
      )}
      <Button {...look(!first)} onClick={() => print()}>
        <Printer {...beside} /> Print it
      </Button>
    </div>
  );
}

export function TagPage({ me, secret, fresh }: { me: string; secret: string; fresh?: Fresh }) {
  const { value, problem: missing } = useTags(me);
  const tag = value?.tags.find((mine) => mine.secret === secret);
  const [sure, setSure] = useState(false);
  const { busy, problem, run, setProblem } = useDo();
  const picture = useWorn(tag?.id)?.square;
  const link = linkFor(secret);
  const choose = (file: File) => run(() => wear(tag!.id, toBytes(tag!.code!), file), 'Hiding your tag in it…');
  const canDelete = !fresh && !tag?.reward && !tag?.finder;
  return (
    <>
      <Screen>
        <Gap />
        <h1>{titleFor(tag, fresh)}</h1>
        <section className="glass hug" data-glass="0.64">
          <Sticker link={link} picture={picture} />
        </section>
        {/* A problem takes this line's place, so it never pushes the buttons off the page. */}
        {problem ? (
          <div className="under">
            <Problem>{problem}</Problem>
          </div>
        ) : (
          <p className="soft tiny under">{adviceFor(tag, fresh)}</p>
        )}
        <div className="stack">
          <Problem>{tag ? '' : missing}</Problem>
          {fresh === 'stuck' ? (
            <Button className="button main" onClick={() => goHome()}>
              Done
            </Button>
          ) : (
            <Uses tag={tag} secret={secret} />
          )}
          <div className="links">
            {busy && <span className="link">{busy}</span>}
            {!busy && tag && fresh !== 'stuck' && (
              <PictureLink tag={tag} worn={!!picture} onFile={choose} onProblem={setProblem} />
            )}
            {!busy && canDelete && (
              <Button className="link danger" onClick={() => setSure(true)}>
                Delete this tag
              </Button>
            )}
          </div>
          {sure && tag && (
            <Ask
              title="Delete this tag?"
              yes="Delete"
              no="Keep it"
              danger
              onNo={() => setSure(false)}
              onYes={() => {
                setSure(false);
                run(() => remove(tag));
              }}
            >
              Any sticker or wallpaper you made from it will stop working.
              {tag.claims ? ' Its past chats go too.' : ''}
            </Ask>
          )}
        </div>
      </Screen>
      <Sheet stickers={Array.from({ length: A_SHEET }, () => ({ link, picture }))} />
    </>
  );
}

type PictureProps = { tag: Mine; worn: boolean; onFile: (file: File) => void; onProblem: (words: string) => void };
function PictureLink({ tag, worn, onFile, onProblem }: PictureProps) {
  if (worn)
    return (
      <Button className="link" onClick={() => takeOff(tag.id)}>
        Use a code
      </Button>
    );
  if (tag.code)
    return (
      <Pick className="link" onFile={onFile}>
        Use a picture
      </Pick>
    );
  return (
    <Button className="link" onClick={() => onProblem(NO_PICTURE)}>
      Use a picture
    </Button>
  );
}
