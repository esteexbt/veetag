// A return without a reward has no payment to show that it's over. The owner's own message
// does it instead: this mark in front of the words means the thing is home.
const HOME = '\u0003';

export const homeAgain = (text: string) => HOME + text;

/** What a message says, and whether it closes the return. Only the owner's can. */
export const readWord = (text: string, fromOwner: boolean): { text: string; isBack?: boolean } =>
  text.startsWith(HOME) ? { text: text.slice(1), isBack: fromOwner } : { text };
