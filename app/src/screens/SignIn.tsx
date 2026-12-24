import type { Started } from '../chain/index.ts';
import { put } from '../kept.ts';
import { behind } from '../live.ts';
import { setMe } from '../nav.ts';
import { useDo } from '../problems.ts';
import { chain } from '../things.ts';
import { Main, PrivacyLink, Problem, TermsLink } from '../ui/Bits.tsx';
import { Button } from '../ui/Button.tsx';

/** In at once. The wallet finishes opening behind the page. */
function enter({ address, done }: Started, busy?: string) {
  setMe(address);
  behind(done, { undo: () => setMe(null), busy, good: 'Ready' });
}

export function useSignIn() {
  const { busy, problem, run } = useDo();
  const signUp = () =>
    run(async () => {
      enter(await (await chain()).signUp('My Veetag'), 'Opening…');
      put('chats', []); // A new person has none, so there is nothing to wait for.
    });
  const signIn = () => run(async () => enter(await (await chain()).signIn()));
  return { busy, problem, signUp, signIn };
}

/** For someone who scanned a tag and needs an account to go on. `why` says what it's for. */
export function Join({ why }: { why: string }) {
  const { busy, problem, signUp, signIn } = useSignIn();
  return (
    <>
      <Problem>{problem}</Problem>
      <Main busy={busy} onClick={signUp}>
        Continue with my fingerprint
      </Main>
      <Button className="button" data-glass="0.35" disabled={!!busy} onClick={signIn}>
        I already have an account
      </Button>
      <p className="soft tiny">
        {why} By going on, you agree to our <TermsLink /> and <PrivacyLink />.
      </p>
    </>
  );
}
