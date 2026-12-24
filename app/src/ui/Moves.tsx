import { ArrowDownLeft, ArrowUpRight, HandCoins, Lock, type LucideIcon, Plus, Undo2 } from 'lucide-preact';
import type { Mine, Move, MoveKind } from '../chain/index.ts';
import { money, shortDate } from '../words.ts';
import { thin } from './icons.ts';

type Look = { Icon: LucideIcon; words: string; sign: '+' | '−' };
const looks: Record<MoveKind, Look> = {
  collected: { Icon: Plus, words: 'Free test dollars', sign: '+' },
  locked: { Icon: Lock, words: 'Locked a reward', sign: '−' },
  returned: { Icon: Undo2, words: 'Took a reward back', sign: '+' },
  earned: { Icon: HandCoins, words: 'Earned a reward', sign: '+' },
  sent: { Icon: ArrowUpRight, words: 'Sent', sign: '−' },
  received: { Icon: ArrowDownLeft, words: 'Received', sign: '+' },
};

/** Why the balance is what it is. Each line opens the public record of it. */
export const Moves = ({ moves, tags }: { moves: Move[]; tags: Mine[] }) => (
  <section className="glass rows" data-glass="0.64">
    {moves.map(({ key, kind, amount, at, hash, id }) => {
      const { Icon, words, sign } = looks[kind];
      const thing = tags.find((tag) => tag.id === id)?.name; // Only this person's phone can read the name.
      return (
        <a
          key={key}
          className="row"
          href={`https://stellar.expert/explorer/testnet/tx/${hash}`}
          target="_blank"
          rel="noreferrer"
        >
          <span className="round">
            <Icon {...thin} />
          </span>
          <span>
            <b>{words}</b>
            <small className="cut">{thing ? `${shortDate(at)}, ${thing}` : shortDate(at)}</small>
          </span>
          <span className="moved">
            {sign}
            {money(amount)}
          </span>
        </a>
      );
    })}
  </section>
);
