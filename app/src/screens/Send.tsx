import { ClipboardPaste, X } from 'lucide-preact';
import { useState } from 'preact/hooks';
import { Told } from '../errors.ts';
import { behind, later } from '../live.ts';
import { useDo } from '../problems.ts';
import { chain, spend } from '../things.ts';
import { Main, Problem } from '../ui/Bits.tsx';
import { Button } from '../ui/Button.tsx';
import { Dollars } from '../ui/Dollars.tsx';
import { Sheet } from '../ui/Sheet.tsx';
import { money, toUnits } from '../words.ts';

const ADDRESS = /\b[CG][A-Z2-7]{55}\b/;
const addressIn = (text: string) => ADDRESS.exec(text.toUpperCase())?.[0];

async function send(me: string, to: string, units: bigint) {
  const address = addressIn(to);
  if (!address) throw new Told("That isn't a Stellar address. It starts with G or C and has 56 letters and numbers.");
  if (address === me) throw new Told('That is your own address.');
  const { sendMoney, tellThem } = await chain();
  const { sent, done } = await sendMoney(me, address, units);
  later(sent, tellThem);
  behind(done, { undo: spend(units), busy: 'Sending…', good: 'Sent' });
}

const Clear = ({ onClick }: { onClick: () => void }) => (
  <Button className="round" aria-label="Clear the address" onClick={onClick}>
    <X size={18} />
  </Button>
);

/** Who gets it. Nobody types one of these, so pasting is one tap. */
function To({ value, onInput }: { value: string; onInput: (value: string) => void }) {
  const [canPaste, setCanPaste] = useState(!!navigator.clipboard?.readText);
  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      onInput(addressIn(text) ?? text.trim());
    } catch {
      setCanPaste(false); // They said no. The phone's own way still works.
    }
  };
  // Once it's a real address, its two ends are what people check.
  if (addressIn(value) === value)
    return (
      <div className="field to">
        <output aria-label="Send to">
          {value.slice(0, 8)}…{value.slice(-8)}
        </output>
        <Clear onClick={() => onInput('')} />
      </div>
    );
  return (
    <div className="field to">
      <input
        value={value}
        placeholder="Stellar address"
        aria-label="Send to"
        autoCapitalize="characters"
        autoComplete="off"
        spellcheck={false}
        onInput={({ currentTarget: { value: typed } }) => onInput(addressIn(typed) ?? typed)}
      />
      {value ? (
        <Clear onClick={() => onInput('')} />
      ) : (
        canPaste && (
          <Button className="link" onClick={paste}>
            <ClipboardPaste size={17} /> Paste
          </Button>
        )
      )}
    </div>
  );
}

/** Where to, and how much. */
export function Send({ me, balance = 0n, onClose }: { me: string; balance?: bigint; onClose: () => void }) {
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const { busy, problem, run } = useDo();
  const units = toUnits(amount);
  const short = units > balance;
  return (
    <Sheet title="Send money" onClose={onClose}>
      {(close) => (
        <>
          <To value={to} onInput={setTo} />
          <div className="how-much">
            <Dollars value={amount} label="How much, in dollars" onInput={setAmount} />
            <p className={short ? 'short' : ''} aria-live="polite">
              {short ? `You only have ${money(balance)}` : `You have ${money(balance)}`}
              <Button className="link" onClick={() => setAmount(money(balance).replace(/[$,]/g, ''))}>
                Use all
              </Button>
            </p>
          </div>
          <Problem>{problem}</Problem>
          <div className="pair">
            <Button className="button" disabled={!!busy} onClick={() => close(onClose)}>
              Cancel
            </Button>
            <Main
              busy={busy}
              disabled={!units || !to || short}
              onClick={() =>
                run(async () => {
                  await send(me, to, units);
                  close(onClose);
                }, 'Sending…')
              }
            >
              Send
            </Main>
          </div>
        </>
      )}
    </Sheet>
  );
}
