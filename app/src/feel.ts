// What the phone does in the hand. Android lets a site buzz whenever it needs to. An iPhone
// only gives a tick under a finger, which ui/Button.tsx takes care of. Everything felt can
// also be seen, so nobody misses anything.

/** Buzz and rest, in thousandths of a second. Each can be told apart without looking. */
const feelings = {
  tap: [10],
  /** The scanner has read a tag. */
  seen: [18],
  good: [16, 70, 22],
  bad: [45, 60, 45],
  /** The one that says it's safe to hand it over. */
  paid: [30, 60, 30, 60, 110],
};

export function feel(what: keyof typeof feelings) {
  navigator.vibrate?.(feelings[what]);
}

/** Every button and link gives a little when it is pressed. */
export function feelPresses() {
  addEventListener(
    'click',
    ({ target, isTrusted }) => {
      if (isTrusted && (target as Element).closest?.('button, a')) feel('tap');
    },
    { capture: true, passive: true },
  );
}
