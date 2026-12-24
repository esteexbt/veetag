import { amountIn } from '../words.ts';

type Props = { value: string; label: string; onInput: (value: string) => void };

/** An amount to type, as big as the money it stands for. */
export const Dollars = ({ value, label, onInput }: Props) => (
  <span className="money amount">
    $
    <span className="typed">
      {/* The same words, unseen, so the field is exactly as wide as what is in it. */}
      <span aria-hidden="true">{value || '0'}</span>
      <input
        inputMode="decimal"
        value={value}
        placeholder="0"
        aria-label={label}
        onInput={({ currentTarget }) => {
          const next = amountIn(currentTarget.value);
          currentTarget.value = next; // What isn't a number never shows.
          onInput(next);
        }}
      />
    </span>
  </span>
);
