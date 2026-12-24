import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import { Button } from './Button.tsx';

/** A button that opens the phone's photos. */
export function Pick({
  onFile,
  children,
  className,
  disabled,
  label,
}: {
  onFile: (file: File) => void;
  children: ComponentChildren;
  className: string;
  disabled?: boolean;
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button className={className} disabled={disabled} aria-label={label} onClick={() => input.current!.click()}>
        {children}
      </Button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={({ currentTarget: from }) => {
          const file = from.files?.[0];
          from.value = ''; // So choosing the same one again still counts.
          if (file) onFile(file);
        }}
      />
    </>
  );
}
