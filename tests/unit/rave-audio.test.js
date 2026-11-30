import test from 'node:test';
import assert from 'node:assert/strict';
import { createRaveAudio } from '../../src/rave-audio.js';

test('procedural audio waits for a gesture, plays each beat once, mutes and suspends', async () => {
  const calls = [];
  const parameter = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {},
    setTargetAtTime(value) { calls.push(['volume', value]); } });
  class Audio {
    constructor() { this.currentTime = 0; this.state = 'suspended'; calls.push(['create']); }
    createGain() { return { gain: parameter(), connect() {}, disconnect() { calls.push(['disconnect']); } }; }
    createOscillator() { return { frequency: parameter(), connect() {}, start() { calls.push(['voice']); },
      stop(time) { if (time === undefined) calls.push(['cancel']); }, disconnect() { calls.push(['disconnect']); } }; }
    resume() { this.state = 'running'; calls.push(['resume']); return Promise.resolve(); }
    suspend() { this.state = 'suspended'; calls.push(['suspend']); return Promise.resolve(); }
  }
  const previous = globalThis.window;
  globalThis.window = { AudioContext: Audio };
  try {
    const audio = createRaveAudio();
    assert.deepEqual(calls, []);
    audio.start();
    audio.update({ elapsed: 0 });
    assert.equal(calls.filter(([kind]) => kind === 'voice').length, 2);
    audio.update({ elapsed: 0.2 });
    assert.equal(calls.filter(([kind]) => kind === 'voice').length, 2);
    audio.setPlaying(false);
    audio.update({ elapsed: 0.5 });
    assert.equal(audio.getState().contextState, 'suspended');
    assert.equal(calls.filter(([kind]) => kind === 'voice').length, 2);
    audio.setPlaying(true);
    audio.toggleMuted();
    audio.update({ elapsed: 0.5 });
    assert.equal(calls.filter(([kind]) => kind === 'voice').length, 2);
    assert.equal(audio.getState().muted, true);
    audio.toggleMuted();
    audio.update({ elapsed: 1 });
    assert.equal(calls.filter(([kind]) => kind === 'voice').length, 4);
    assert.equal(calls.filter(([kind]) => kind === 'create').length, 1);
    assert.equal(calls.filter(([kind]) => kind === 'cancel').length, 0, 'pause/resume preserves notes');
    audio.setPlaying(false);
    audio.start();
    assert.equal(calls.filter(([kind]) => kind === 'cancel').length, 4, 'restart cancels every old voice');
    assert.equal(calls.filter(([kind]) => kind === 'disconnect').length, 8, 'oscillators and envelopes disconnect');
    audio.update({ elapsed: 0 });
    assert.equal(calls.filter(([kind]) => kind === 'voice').length, 6, 'new flight starts only its first beat');
  } finally { globalThis.window = previous; }
});

test('missing or rejected audio leaves the visual rhythm available without throwing', async () => {
  const previous = globalThis.window;
  try {
    globalThis.window = {};
    const missing = createRaveAudio();
    missing.start(); missing.setPlaying(true); missing.update({ elapsed: 1 });
    assert.equal(missing.getState().available, false);
    globalThis.window = { AudioContext: class { constructor() { throw new Error('Unavailable'); } } };
    const rejected = createRaveAudio();
    rejected.start();
    assert.equal(rejected.getState().available, false);
  } finally { globalThis.window = previous; }
});
