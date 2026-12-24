import type { ComponentChildren } from 'preact';
import { Button } from './Button.tsx';
import { Sheet } from './Sheet.tsx';

type Props = {
  title: string;
  children: ComponentChildren;
  yes: string;
  no?: string;
  danger?: boolean;
  onYes: () => void;
  onNo: () => void;
};

/** Asks before something that's hard to take back. Tapping outside means no. */
export const Ask = ({ title, children, yes, no = 'Cancel', danger = false, onYes, onNo }: Props) => (
  <Sheet title={title} onClose={onNo}>
    {(close) => (
      <>
        <p>{children}</p>
        <div className="pair">
          <Button className="button" onClick={() => close(onNo)}>
            {no}
          </Button>
          <Button className={`button main${danger ? ' red' : ''}`} onClick={() => close(onYes)}>
            {yes}
          </Button>
        </div>
      </>
    )}
  </Sheet>
);
