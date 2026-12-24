// A return without a reward is closed by one message from the owner, and by nobody else.
import assert from 'node:assert/strict';
import test from 'node:test';
import { homeAgain, readWord } from '../src/said.ts';

test('the owner can say it is back, and people only see the words', () => {
  assert.deepEqual(readWord(homeAgain('I have it back'), true), { text: 'I have it back', isBack: true });
});

test('a finder cannot close the return for them', () => {
  assert.equal(readWord(homeAgain('I have it back'), false).isBack, false);
});

test('writing the same words by hand closes nothing', () => {
  assert.deepEqual(readWord('I have it back', true), { text: 'I have it back' });
});
