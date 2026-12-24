import { useState } from 'preact/hooks';
import { behind, later } from '../live.ts';
import { go } from '../nav.ts';
import { useDo } from '../problems.ts';
import { hangHere } from '../ring/bell.ts';
import { addTag, chain, edit } from '../things.ts';
import { Back, Main, Problem } from '../ui/Bits.tsx';
import { Button } from '../ui/Button.tsx';
import { thin } from '../ui/icons.ts';
import { type Kind, kinds } from '../ui/kinds.tsx';
import { Screen } from '../ui/Screen.tsx';

const exampleFor = (chosen?: Kind) =>
  !chosen ? 'Black backpack' : chosen.kind === 'other' ? 'What is it?' : `My ${chosen.example}`;

/** Names a thing and gives it a tag. `blank` is the secret of a sticker that is already on it. */
export function Add({ me, blank }: { me: string; blank?: string }) {
  const [chosen, setChosen] = useState<Kind>();
  const [name, setName] = useState('');
  const { busy, problem, run } = useDo();
  const make = async ({ kind, name: usual }: Kind) => {
    const item = { kind, name: name.trim() || (kind === 'other' ? 'Thing' : usual) };
    const { tag, sent, done } = await (await chain()).makeTag(me, item, blank);
    addTag(tag);
    go({ name: 'tag', secret: tag.secret, fresh: blank ? 'stuck' : 'new' }, true);
    behind(done, { undo: () => edit(tag.secret, null), busy: 'Saving…', good: 'Saved', sent });
    later(done, () => hangHere(me, tag));
  };
  return (
    <Screen>
      <Back />
      <h1>{blank ? 'What did you stick it on?' : 'What are you tagging?'}</h1>
      <section className="glass" data-glass="0.64">
        <div className="kinds" role="radiogroup" aria-label="Kind of item">
          {kinds.map((kind) => (
            <Button key={kind.kind} role="radio" aria-checked={kind === chosen} onClick={() => setChosen(kind)}>
              <span className="round">
                <kind.Icon {...thin} />
              </span>
              {kind.name}
            </Button>
          ))}
        </div>
        <label className="field">
          <span>Name it</span>
          <input
            value={name}
            maxLength={40}
            placeholder={exampleFor(chosen)}
            onInput={(event) => setName(event.currentTarget.value)}
          />
        </label>
        <p className="hint">Only you can see this name.</p>
      </section>
      <div className="stack">
        <Problem>{problem}</Problem>
        <Main busy={busy} disabled={!chosen} onClick={() => run(() => make(chosen!))}>
          {blank ? 'Make it mine' : 'Make my tag'}
        </Main>
        {!blank && (
          <Button className="link" onClick={() => go({ name: 'stickers' })}>
            Print blank stickers for later
          </Button>
        )}
      </div>
    </Screen>
  );
}
