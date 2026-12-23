import { Laptop, Printer, Smartphone } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { behind, chain, edit, go, goHome, owns, useDo, useTags, yours } from '../state';
import { Ask } from '../ui/Ask';
import { Problem } from '../ui/Bits';
import { Screen } from '../ui/Screen';
import { Gap } from '../ui/Top';
import { Sticker } from '../ui/Tag';

export const linkFor = (secret: string) => `${location.origin}/t#${secret}`;

export function TagPage({ me, secret, fresh }: { me: string; secret: string; fresh?: boolean }) {
  const { value, problem: missing } = useTags(me);
  const tag = value?.tags.find((t) => t.secret === secret);
  const [sure, setSure] = useState(false);
  const { busy, problem, run } = useDo();
  const link = linkFor(secret);
  const screen = tag?.kind === 'phone' || tag?.kind === 'laptop'; // It can wear its tag, so that comes first.
  const remove = () => run('Waiting for you…', async () => {
    const { sent, done } = await (await chain()).retire(secret);
    const undo = edit(secret, null);
    goHome();
    behind(done, undo, 'Deleting…', 'Deleted', sent);
  });
  return (
    <>
      <Screen>
        <Gap />
        <h1>{!tag ? 'Your tag' : fresh ? `${owns(yours(tag.name))} tag is ready` : tag.name}</h1>
        <section className="glass hug" data-glass="0.64">
          <Sticker link={link} />
        </section>
        <p className="soft small under">{screen ? 'Put it on the lock screen, or print it 5 cm wide.' : 'Prints 5 cm wide. Stick it where a stranger would look first.'}</p>
        <div className="stack">
          <Problem>{problem || (tag ? '' : missing)}</Problem>
          <div className="pair tall">
            {/* Only for things with a screen. Your keys on your phone's lock screen would say the wrong thing. */}
            {tag && ['phone', 'laptop', 'other'].includes(tag.kind) && (
              <button className={`button${screen ? ' main' : ''}`} data-glass={screen ? undefined : '0.35'} onClick={() => go({ name: 'wallpaper', secret })}>
                {tag.kind === 'laptop' ? <Laptop size={19} strokeWidth={1.7} /> : <Smartphone size={19} strokeWidth={1.7} />} Wallpaper
              </button>
            )}
            <button className={`button${screen ? '' : ' main'}`} data-glass={screen ? '0.35' : undefined} onClick={() => print()}><Printer size={19} strokeWidth={1.7} /> Print it</button>
          </div>
          {!fresh && !tag?.reward && !tag?.finder && <button className="link danger" disabled={!!busy} onClick={() => setSure(true)}>{busy || 'Delete this tag'}</button>}
          {sure && (
            <Ask title="Delete this tag?" yes="Delete" no="Keep it" danger onNo={() => setSure(false)} onYes={() => { setSure(false); remove(); }}>
              Any sticker or wallpaper you made from it will stop working.{tag?.claims ? ' Its past chats go too.' : ''}
            </Ask>
          )}
        </div>
      </Screen>
      {/* Paper only: twelve of the same sticker, 5 cm wide each. */}
      <div className="sheet" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <Sticker key={i} link={link} />)}</div>
    </>
  );
}
