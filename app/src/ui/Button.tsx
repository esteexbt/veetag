import { type ComponentProps, options } from 'preact';

/** An iPhone or iPad: it can't buzz, but it has switches that tick. */
const ticksByTouch = !navigator.vibrate && 'switch' in HTMLInputElement.prototype && navigator.maxTouchPoints > 0;

// A tap can take its own button off the page. Draw a moment later, so the tick comes first.
if (ticksByTouch) options.debounceRendering = (draw) => void setTimeout(draw);

/**
 * An iPhone gives one small tick when a finger lands on a switch, and no other way. So on
 * an iPhone an unseen switch lies over each button. The tap still reaches the button. The
 * switch's own click stops here, or the button would hear it twice.
 */
const Tick = () => (
  <label className="tick" aria-hidden="true">
    <input type="checkbox" tabIndex={-1} onClick={(event) => event.stopPropagation()} {...{ switch: '' }} />
  </label>
);

/** Every button in the app. */
export const Button = ({ children, ...rest }: ComponentProps<'button'>) => (
  <button type="button" {...rest}>
    {children}
    {ticksByTouch && <Tick />}
  </button>
);
