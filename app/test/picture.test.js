// A picture made today must still be read years from now, so these tests also hold
// one picture's code to an answer that must never change.
import assert from 'node:assert/strict';
import test from 'node:test';
import { secretOf } from '../src/chain/seal.ts';
import { disguise } from '../src/picture/hide.ts';
import { read } from '../src/picture/read.ts';

const code = Uint8Array.from([7, 99, 201, 3, 250, 17, 88, 140]);
const WIDE = 320;
const draw = (paint) => {
  const data = new Uint8ClampedArray(WIDE * WIDE * 4);
  for (let i = 0; i < WIDE * WIDE; i++)
    data.set([...paint((i % WIDE) / WIDE, Math.floor(i / WIDE) / WIDE), 255], i * 4);
  return { data, width: WIDE, height: WIDE };
};
/** The picture on white paper on a grey table, turned a quarter `turns` times. */
const lay = (picture, turns = 0) => {
  const width = 480;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  const edge = Math.floor((width - picture.width) / 2);
  for (let y = 0; y < width; y++)
    for (let x = 0; x < width; x++) {
      let [u, v] = [x - edge, y - edge];
      for (let i = 0; i < turns; i++) [u, v] = [v, picture.width - 1 - u];
      const inside = u >= 0 && v >= 0 && u < picture.width && v < picture.width;
      const paper = Math.min(x, y, width - x, width - y) > edge - 24;
      for (let c = 0; c < 3; c++)
        data[(y * width + x) * 4 + c] = inside ? picture.data[(v * picture.width + u) * 4 + c] : paper ? 250 : 110;
    }
  return { data, width, height: width };
};

const pictures = {
  'plain white': () => [255, 255, 255],
  'plain black': () => [0, 0, 0],
  'a sunset': (x, y) => [240 - y * 120, 120 + x * 40, 60 + y * 150],
  'a cartoon': (x, y) =>
    Math.hypot(x - 0.5, y - 0.45) < 0.25 ? [235, 180, 140] : y > 0.75 ? [240, 170, 60] : [60, 120, 180],
  'hard black and white': (x, y) => ((Math.floor(x * 5) + Math.floor(y * 5)) % 2 ? [255, 255, 255] : [0, 0, 0]),
};
for (const [name, paint] of Object.entries(pictures))
  test(`${name} carries a code, whichever way up`, () => {
    const made = disguise(draw(paint), code);
    assert.ok(made);
    for (const turns of [0, 1, 2, 3]) assert.deepEqual(read(lay(made, turns)), code);
  });

test('an ordinary picture has no code', () => {
  assert.equal(read(lay(draw(pictures['a cartoon']))), undefined);
  assert.equal(read(draw(pictures['a sunset'])), undefined);
});

test('a code always opens the same tag', async () => {
  assert.equal(
    Buffer.from(await secretOf(code)).toString('hex'),
    '92ae09412f0121240ae9655730acc65260cb5357582bf6d8ae5e2eda339d0800',
  );
});
