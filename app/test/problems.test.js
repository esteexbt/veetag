// When something goes wrong, people must be told the right thing.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Refused, refusal, Told } from '../src/errors.ts';
import { CANCELLED, explain, isCalm } from '../src/problems.ts';

/** How Stellar puts it: a number, and nothing about whose it is. */
const stellar = (code) => new Error(`Transaction simulation failed: "HostError: Error(Contract, #${code})"`);
const after = (method, code) => explain(refusal(method, stellar(code)));

test('the same number means different things in different contracts', () => {
  assert.equal(after('found', 10), 'The owner is taking the reward back.');
  assert.equal(after('add_reward', 10), "You don't have enough money for that.");
  assert.equal(after('transfer', 10), "You don't have enough money for that.");
  assert.equal(after('register', 1), 'That tag already exists.');
  assert.equal(after('collect', 1), "You've had today's $50. Come back tomorrow.");
});

test('an error that is not from a contract passes through', () => {
  const error = new Error('Failed to fetch');
  assert.equal(refusal('pay', error), error);
  assert.match(explain(error), /offline/);
});

test('changing your mind is not an error', () => {
  const closed = Object.assign(new Error('The operation was not allowed.'), { name: 'NotAllowedError' });
  assert.equal(explain(closed), CANCELLED);
  assert.ok(isCalm(CANCELLED));
  assert.ok(!isCalm(after('found', 6)));
});

test('words already meant for the person are left alone', () => {
  assert.equal(explain(new Told('Try Chrome.')), 'Try Chrome.');
});

test('the useful part is found when it is inside another error', () => {
  assert.match(
    explain({ message: 'Request failed', cause: { error: 'Too many tries. Wait a minute.' } }),
    /Wait a minute/,
  );
});

test('a surprise never shows code to the person', (t) => {
  t.mock.method(console, 'error', () => {});
  assert.equal(explain(new TypeError('x is undefined')), "That didn't go through. Try again.");
  assert.equal(explain(new Refused('pay', 99)), "That didn't go through. Try again.");
  assert.equal(explain(undefined), "That didn't go through. Try again.");
});
