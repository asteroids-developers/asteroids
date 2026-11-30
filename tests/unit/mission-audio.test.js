import test from 'node:test';
import assert from 'node:assert/strict';
import { createMissionAudio } from '../../src/mission-audio.js';

function audioScene() {
  const track = { paused: true, starts: 0, pause() { this.paused = true; },
    play() { this.paused = false; this.starts++; return Promise.resolve(); } };
  const rave = { playing: false, starts: 0, start() { this.playing = true; this.starts++; },
    setPlaying(value) { this.playing = value; } };
  return { track, rave, audio: createMissionAudio(track, rave) };
}

test('rave replaces an already playing OIIA track and pause leaves both sources silent', () => {
  const { track, rave, audio } = audioScene();
  audio.start(false);
  assert.equal(track.paused, false);
  assert.equal(rave.playing, false);
  audio.start(true);
  assert.equal(track.paused, true);
  assert.equal(rave.playing, true);
  assert.equal(track.starts, 1, 'rave must not start OIIA a second time');
  audio.setPlaying(true, false);
  assert.equal(track.paused, true);
  assert.equal(rave.playing, false);
  audio.setPlaying(true, true);
  assert.equal(track.paused, true);
  assert.equal(rave.playing, true);
});

test('selecting rave silences OIIA; returning to a classic mission preserves its soundtrack', () => {
  const { track, rave, audio } = audioScene();
  audio.start(false);
  audio.select(true);
  assert.equal(track.paused, true);
  assert.equal(rave.playing, false);
  audio.start(true);
  audio.select(false);
  assert.equal(rave.playing, false);
  audio.start(false);
  assert.equal(track.paused, false);
  assert.equal(track.starts, 2);
  audio.setPlaying(false, false);
  assert.equal(track.paused, false, 'regular mission audio keeps its existing pause behavior');
});

test('missions that explicitly disable OIIA remain silent instead of starting either soundtrack', () => {
  const { track, rave, audio } = audioScene();
  audio.start(false);
  audio.start(false, false);
  assert.equal(track.paused, true);
  assert.equal(track.starts, 1);
  assert.equal(rave.playing, false);
});
