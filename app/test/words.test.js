// What people read: money, time and names.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ago, amountIn, dollars, hasOrHave, money, owns, toUnits, yours } from '../src/words.ts';

test('money keeps its cents', () => {
  assert.equal(money(dollars(50)), '$50.00');
  assert.equal(money(toUnits('12.5')), '$12.50');
  assert.equal(toUnits('0.1') + toUnits('0.2'), toUnits('0.3')); // Whole numbers inside, so nothing is lost.
});

test('nonsense is worth nothing', () => {
  for (const typed of ['', '.', 'ten', '1.2.3']) assert.equal(toUnits(typed), 0n);
});

test('an amount can only hold an amount', () => {
  assert.equal(amountIn('$1,000.505'), '1000.50');
  assert.equal(amountIn('5.'), '5.');
  assert.equal(amountIn('1.2.3'), '1.2');
  assert.equal(amountIn('-3e9'), '39');
});

test('time is said the way people say it', () => {
  const before = (minutes) => ago(Date.now() / 1000 - minutes * 60);
  assert.equal(before(0), 'just now');
  assert.equal(before(1), '1 minute ago');
  assert.equal(before(59), '59 minutes ago');
  assert.equal(before(60), '1 hour ago');
  assert.equal(before(60 * 24 * 3), '3 days ago');
  assert.equal(before(-5), 'just now'); // Stellar's clock can be a little ahead of the phone's.
});

test('names read well in a sentence', () => {
  assert.equal(yours('Black backpack'), 'Your black backpack');
  assert.equal(yours('Keys', 'your'), 'your keys');
  assert.equal(yours('ID card'), 'Your ID card');
  assert.equal(yours('MacBook'), 'Your MacBook');
  assert.equal(yours('My school bag', 'your'), 'your school bag');
  assert.equal(`Your keys ${hasOrHave('Keys')}`, 'Your keys have');
  assert.equal(`Your bag ${hasOrHave('Bag')}`, 'Your bag has');
  assert.equal(owns('bag'), "bag's");
  assert.equal(owns('keys'), "keys'");
});
