// The heavy work, away from the page, so nothing on screen ever stutters.
import readQr from 'jsqr';
import { disguise } from './hide.ts';
import type { Pixels } from './listen.ts';
import { read } from './read.ts';

export type Job = { hide: Pixels; code: Uint8Array } | { look: Pixels };
/** A link from an ordinary code, or the hidden code of a picture. */
export type Seen = { link?: string; code?: Uint8Array };

self.onmessage = ({ data: { id, job } }: MessageEvent<{ id: number; job: Job }>) => {
  let answer: Pixels | Seen | undefined;
  if ('hide' in job) answer = disguise(job.hide, job.code);
  else {
    const { data, width, height } = job.look;
    const link = readQr(data, width, height)?.data;
    answer = link ? { link } : { code: read(job.look) };
  }
  postMessage({ id, answer });
};
