import { useLayoutEffect, useRef } from 'preact/hooks';
import { money } from '../words.ts';

const FIRST = 850; // How long the first number rolls. Each one after it stops a little later.
const LATER = 170;
const STOP = 'cubic-bezier(0.16, 0.9, 0.24, 1)'; // Fast, then settling into place.

type ReelProps = { digit: number; of: bigint; place: number; up: boolean; rollIn: boolean };
/** One number `of` an amount. It is plain text until the amount changes, and only then becomes a wheel. */
function Reel({ digit, of, place, up, rollIn }: ReelProps) {
  const strip = useRef<HTMLSpanElement>(null);
  const before = useRef(rollIn ? { digit: 0 } : { digit, of });
  useLayoutEffect(() => {
    const { digit: from, of: last } = before.current;
    before.current = { digit, of };
    if (last === of) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const wheel = strip.current!;
    /** The strip goes twice round from 0 to 9, so there is always somewhere to roll to. */
    const at = (n: number) => ({ translate: `0 ${-n}em` });
    wheel.parentElement!.classList.add('rolling');
    const roll = wheel.animate(up ? [at(from), at(digit + 10)] : [at(from + 10), at(digit)], {
      duration: FIRST + place * LATER,
      easing: STOP,
    });
    const stop = () => wheel.parentElement?.classList.remove('rolling');
    roll.onfinish = stop;
    return () => roll.cancel();
  }, [of]);
  return (
    <span className="reel">
      <span>{digit}</span>
      <span ref={strip} aria-hidden="true" />
    </span>
  );
}

/**
 * An amount whose numbers roll when it changes: up for more, down for less. `rollIn` is for
 * one that has just been won.
 */
export function Rolling({ units, rollIn = false }: { units: bigint; rollIn?: boolean }) {
  const last = useRef(units);
  const shown = useRef(false);
  const up = units >= last.current;
  const isLater = shown.current; // A number that wasn't there before rolls in from nothing.
  useLayoutEffect(() => {
    last.current = units;
    shown.current = true;
  }, [units]);
  const letters = [...money(units)];
  return letters.map((letter, i) => {
    const place = letters.length - i; // Counted from the right, so cents stay cents.
    return /\d/.test(letter) ? (
      <Reel key={place} digit={Number(letter)} of={units} place={i} up={up} rollIn={rollIn || isLater} />
    ) : (
      <span key={`${letter}${place}`}>{letter}</span>
    );
  });
}
