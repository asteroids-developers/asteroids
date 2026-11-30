import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecords } from '../../src/records.js';

function storage() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}

test('records persist per mission and never decrease', () => {
  const disk = storage();
  const records = createRecords(() => disk);
  assert.equal(records.best('first-flight'), 0);
  assert.equal(records.record('first-flight', 250), true);
  assert.equal(records.record('first-flight', 100), false);
  assert.equal(records.record('first-flight', 250), false);
  assert.equal(records.best('short-dash'), 0);
  assert.equal(createRecords(() => disk).best('first-flight'), 250);
  assert.equal(records.record('first-flight', 500), true);
});

test('invalid saved data and scores do not corrupt records', () => {
  const disk = storage();
  const records = createRecords(() => disk);
  for (const value of ['broken', '-1', '1.5', 'null', '"300"', '{}', '1e100']) {
    disk.setItem('asteroids:best-score:v1:first-flight', value);
    assert.equal(records.best('first-flight'), 0);
  }
  for (const value of [-1, 1.5, NaN, Infinity, '300', Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(records.record('first-flight', value), false);
  }
  assert.equal(records.record('first-flight', 100), true);
  assert.equal(records.best('first-flight'), 100);
});

test('blocked storage and quota failures retain session records', () => {
  for (const getStorage of [
    () => { throw new Error('blocked'); },
    () => ({ getItem: () => '50', setItem: () => { throw new Error('quota'); } }),
  ]) {
    const records = createRecords(getStorage);
    assert.equal(records.record('first-flight', 200), true);
    assert.equal(records.best('first-flight'), 200);
    assert.equal(records.record('first-flight', 100), false);
  }
});
