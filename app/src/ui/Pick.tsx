import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';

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
      <button className={className} disabled={disabled} aria-label={label} onClick={() => input.current!.click()}>
        {children}
      </button>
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
