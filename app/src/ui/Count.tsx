import type { ComponentChildren } from 'preact';

/**
 * An icon with a number of new things on it. The icon's line stops short of the number
 * and carries on after it. With nothing new, the line closes again.
 */
export const Counted = ({ count, children }: { count: number; children: ComponentChildren }) => (
  <span className={`counted${count ? ' some' : ''}`}>
    <span className="cut-out">{children}</span>
    {count > 0 && <b className="count">{count > 9 ? '9+' : count}</b>}
  </span>
);
