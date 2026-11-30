import test from 'node:test';
import assert from 'node:assert/strict';
import { createHighScores } from '../../src/high-scores.js';

const key = missionId => 'asteroids:best-score:v1:' + missionId;
function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test('records survive a fresh score store and remain separate for each mission', () => {
  const storage = memoryStorage();
  const scores = createHighScores(() => storage);
  assert.equal(scores.get('first-flight'), 0);
  assert.equal(scores.record('first-flight', 520), 520);
  assert.equal(scores.record('short-dash', 100), 100);
  const reloaded = createHighScores(() => storage);
  assert.equal(reloaded.get('first-flight'), 520);
  assert.equal(reloaded.get('short-dash'), 100);
  assert.equal(reloaded.get('new-mission'), 0);
});

test('lower and equal results never replace a record', () => {
  const storage = memoryStorage();
  const scores = createHighScores(() => storage);
  scores.record('first-flight', 520);
  assert.equal(scores.record('first-flight', 100), 520);
  assert.equal(scores.record('first-flight', 520), 520);
  assert.equal(storage.getItem(key('first-flight')), '520');
  assert.equal(scores.record('first-flight', 700), 700);
  assert.equal(storage.getItem(key('first-flight')), '700');
});

test('corrupt and invalid stored values are ignored and can be replaced', () => {
  for (const value of ['broken', '', 'null', 'true', '[]', '{}', '"520"', '-1', '1.5', '1e999', '9007199254740992']) {
    const storage = memoryStorage();
    storage.setItem(key('first-flight'), value);
    const scores = createHighScores(() => storage);
    assert.equal(scores.get('first-flight'), 0, value);
    assert.equal(scores.record('first-flight', 20), 20, value);
    assert.equal(storage.getItem(key('first-flight')), '20', value);
  }
});

test('invalid submitted scores cannot overwrite a valid record', () => {
  const storage = memoryStorage();
  const scores = createHighScores(() => storage);
  scores.record('first-flight', 20);
  for (const value of [-1, 1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1, '100', null, undefined]) {
    assert.equal(scores.record('first-flight', value), 20);
  }
  assert.equal(storage.getItem(key('first-flight')), '20');
});

test('storage access is lazy and denied access keeps records in memory', () => {
  let accesses = 0;
  const scores = createHighScores(() => {
    accesses++;
    throw new Error('Storage denied');
  });
  assert.equal(accesses, 0);
  assert.equal(scores.record('first-flight', 520), 520);
  assert.equal(scores.get('first-flight'), 520);
  assert.equal(scores.record('first-flight', 20), 520);
  assert.equal(scores.get('short-dash'), 0);
});

test('storage read and write failures preserve the best result in memory', () => {
  for (const storage of [
    { getItem() { throw new Error('Read denied'); }, setItem() { throw new Error('Write denied'); } },
    { getItem() { return '100'; }, setItem() { throw new Error('Quota exceeded'); } },
    undefined,
  ]) {
    const scores = createHighScores(() => storage);
    assert.equal(scores.record('first-flight', 520), 520);
    assert.equal(scores.get('first-flight'), 520);
    assert.equal(scores.record('first-flight', 20), 520);
  }
});

test('a newer persisted record is respected before saving another result', () => {
  const storage = memoryStorage();
  const scores = createHighScores(() => storage);
  scores.record('first-flight', 100);
  storage.setItem(key('first-flight'), '700');
  assert.equal(scores.record('first-flight', 520), 700);
  assert.equal(storage.getItem(key('first-flight')), '700');
});
