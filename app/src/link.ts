// What is written in a sticker's square code. The secret travels after the #, so it
// never reaches a web server.
import { toText } from './bytes.ts';

export const linkFor = (secret: string) => `${location.origin}/t#${secret}`;

/** The secret inside a Veetag link, from this site or any other. */
export const secretIn = (text: string) => /\/t#([\w-]{43})$/.exec(text.trim())?.[1];

/** A secret for a sticker that isn't on anything yet. */
export const newSecret = () => toText(crypto.getRandomValues(new Uint8Array(32)));
