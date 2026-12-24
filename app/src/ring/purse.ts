// What is signed about money, written the same way by our server and by the phones.

/** A phone asking for its owner's payments to ring it. */
export const purseWords = (words: string) => new TextEncoder().encode(`veetag purse ${words}`);

/** `reward`: for returning something. `money`: someone sent it. */
export type Payment = { kind: 'reward' | 'money'; amount: string; hash: string };
/** Our server saying a payment is real, to one phone. public/sw.js checks it before it shows any amount. */
export const paidWords = ({ kind, amount, hash }: Payment, url: string) => `veetag ${kind} ${amount} ${hash} ${url}`;
