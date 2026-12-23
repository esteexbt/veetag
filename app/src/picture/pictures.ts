// The picture a tag wears instead of a plain code. Pictures never leave this phone:
// they are changed here, kept here, and only ever printed or saved by their owner.
import { useEffect, useReducer } from 'preact/hooks';
import { Told } from '../state';
import type { Pixels } from './hidden';
import type { Job, Seen } from './worker';

let worker: Worker | undefined;
let count = 0;
const waiting = new Map<number, (answer: unknown) => void>();
function ask<T>(job: Job, moved: Transferable[]): Promise<T> {
  worker ??= Object.assign(new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }), {
    onmessage: ({ data }: MessageEvent<{ id: number; answer: unknown }>) => { waiting.get(data.id)?.(data.answer); waiting.delete(data.id); },
  });
  const id = ++count;
  worker.postMessage({ id, job }, moved);
  return new Promise((done) => waiting.set(id, done as (answer: unknown) => void));
}
const plain = ({ data, width, height }: ImageData): Pixels => ({ data, width, height });

/** Looks at one picture from the camera for either kind of tag. */
export const lookAt = (frame: ImageData) => ask<Seen>({ look: plain(frame) }, [frame.data.buffer]);

/** Opens whatever they chose, or says why it can't be used. */
async function open(file: File): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
  } catch {
    URL.revokeObjectURL(image.src);
    throw new Told(
      /\.hei[cf]$/i.test(file.name) ? "This browser can't open that kind of photo. Take a screenshot of it and use that."
      : file.type.startsWith('image/') ? "That picture is damaged or can't be opened here. Try another."
      : "That isn't a picture. Choose a photo or an image.",
    );
  }
  if (file.type !== 'image/svg+xml' && Math.min(image.naturalWidth, image.naturalHeight) < 160) throw new Told('That picture is too small. Choose a bigger one.');
  return image;
}

const canvasOf = (width: number, height: number) => {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff'; // Behind anything see-through.
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
};
const blobOf = (canvas: HTMLCanvasElement, type: string) => new Promise<Blob>((done) => canvas.toBlob((blob) => done(blob!), type, 0.9));

/** `square` has the code in it. `whole` is the photo for a lock screen. */
export type Worn = { square: string; whole: string };
const SIDE = 650;
const SHELF = 'veetag.pictures.2';
caches.delete('veetag.pictures').catch(() => {}); // The first ones had their corners drawn in.
const place = (id: string, part: string) => `/pictures/${id}/${part}`;

const worn = new Map<string, Worn>();
const watching = new Set<() => void>();
const tell = () => watching.forEach((look) => look());
function show(id: string, square: Blob, whole: Blob) {
  worn.set(id, { square: URL.createObjectURL(square), whole: URL.createObjectURL(whole) });
  tell();
}

// Bring back the ones made before.
(async () => {
  const shelf = await caches.open(SHELF);
  for (const { url } of await shelf.keys()) {
    const [, id] = /\/pictures\/([\w-]+)\/square$/.exec(url) ?? [];
    const [square, whole] = id ? await Promise.all(['square', 'whole'].map((part) => shelf.match(place(id, part)))) : [];
    if (square && whole) show(id, await square.blob(), await whole.blob());
  }
})().catch(console.error);

/** The picture this tag wears, if it wears one. */
export function useWorn(id?: string): Worn | undefined {
  const [, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { const look = () => again(0); watching.add(look); return () => { watching.delete(look); }; }, []);
  return id ? worn.get(id) : undefined;
}

/** Hide a tag's code in a picture, and have the tag wear it. */
export async function wear(id: string, code: Uint8Array, file: File) {
  const image = await open(file);
  const { naturalWidth: w, naturalHeight: h } = image;
  // A drawing made of shapes has no real size, so it is always drawn big.
  const scale = file.type === 'image/svg+xml' ? 1600 / Math.max(w, h) : Math.min(1, 2600 / Math.max(w, h));
  const photo = canvasOf(Math.round(w * scale), Math.round(h * scale));
  photo.ctx.drawImage(image, 0, 0, photo.canvas.width, photo.canvas.height);
  URL.revokeObjectURL(image.src);
  // The middle, but higher up in a tall picture, where the face usually is.
  const { width, height } = photo.canvas;
  const side = Math.min(width, height);
  const { ctx } = canvasOf(SIDE, SIDE);
  ctx.drawImage(photo.canvas, (width - side) / 2, (height - side) * 0.3, side, side, 0, 0, SIDE, SIDE);
  const pixels = ctx.getImageData(0, 0, SIDE, SIDE);
  const made = await ask<Pixels | undefined>({ hide: plain(pixels), code }, [pixels.data.buffer]);
  if (!made) throw new Told("That picture won't scan well. Try one with softer colours.");
  const { canvas, ctx: last } = canvasOf(made.width, made.height);
  last.putImageData(new ImageData(made.data as Uint8ClampedArray<ArrayBuffer>, made.width), 0, 0);
  const [square, whole] = await Promise.all([blobOf(canvas, 'image/png'), blobOf(photo.canvas, 'image/jpeg')]);
  show(id, square, whole);
  // Kept for next time. If the phone has no room, it still works until the page closes.
  caches.open(SHELF).then((shelf) => Promise.all([shelf.put(place(id, 'square'), new Response(square)), shelf.put(place(id, 'whole'), new Response(whole))])).catch(console.error);
}

/** Back to the plain code. Stickers already printed with the picture still work. */
export function takeOff(id: string) {
  worn.delete(id);
  tell();
  caches.open(SHELF).then((shelf) => Promise.all(['square', 'whole'].map((part) => shelf.delete(place(id, part))))).catch(console.error);
}
