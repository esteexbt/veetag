import { useEffect, useState } from 'preact/hooks';
import { go } from '../nav.ts';
import { Bar, Main } from '../ui/Bits.tsx';
import { Screen } from '../ui/Screen.tsx';
import { Join } from './SignIn.tsx';

/** A blank sticker nobody has claimed yet, or one whose tag was deleted. Whoever has it can use it. */
export function NewSticker({ me, secret }: { me: string | null; secret: string }) {
  const [joining, setJoining] = useState(false);
  const name = () => go({ name: 'add', secret }, true);
  useEffect(() => {
    if (joining && me) name(); // They have just signed in, so carry on.
  }, [joining, me]);
  return (
    <Screen>
      <Bar home={!!me} />
      <h1>Make this sticker yours</h1>
      <section className="glass" data-glass="0.64">
        <p>It's new. Stick it on something and give it a name. If you lose it, whoever scans this can reach you.</p>
        <p className="also">Was it already on something? Then its owner has deleted this tag, or never set it up.</p>
      </section>
      <div className="stack">
        {joining && !me ? (
          <Join why="This keeps the tag yours." />
        ) : (
          <>
            <Main onClick={me ? name : () => setJoining(true)}>Make it mine</Main>
            <p className="soft tiny">Free, with nothing to install</p>
          </>
        )}
      </div>
    </Screen>
  );
}
