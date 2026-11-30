import { RAVE } from './game/rave.js';

// Original procedural score: no files, network requests or autoplay before a gesture.
export function createRaveAudio() {
  let context, output;
  let muted = false;
  let lastBeat = -1;
  let available = Boolean(window.AudioContext || window.webkitAudioContext);
  const voices = new Set();

  function setPlaying(playing) {
    if (!context) return;
    const promise = playing ? context.resume() : context.suspend();
    promise.catch(() => { available = false; });
  }

  function start() {
    lastBeat = -1;
    // Pausing preserves a note; a new flight must discard the old score entirely.
    for (const voice of voices) {
      voice.oscillator.onended = null;
      voice.oscillator.stop();
      voice.oscillator.disconnect();
      voice.envelope.disconnect();
    }
    voices.clear();
    if (!available) return;
    try {
      if (!context) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        context = new Audio();
        output = context.createGain();
        output.gain.value = muted ? 0 : 0.22;
        output.connect(context.destination);
      }
      setPlaying(true);
    } catch { available = false; }
  }

  function tone(frequency, duration, type, gain, slide = frequency) {
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(slide, now + duration);
    envelope.gain.setValueAtTime(gain, now);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(envelope);
    envelope.connect(output);
    const voice = { oscillator, envelope };
    voices.add(voice);
    oscillator.start(now);
    oscillator.stop(now + duration);
    oscillator.onended = () => {
      oscillator.disconnect(); envelope.disconnect(); voices.delete(voice);
    };
  }

  return {
    start, setPlaying,
    toggleMuted() {
      muted = !muted;
      if (output) output.gain.setTargetAtTime(muted ? 0 : 0.22, context.currentTime, 0.01);
      return muted;
    },
    getState: () => ({ muted, available, contextState: context?.state ?? 'uninitialized' }),
    update(state) {
      if (!available || !context || context.state !== 'running') return;
      const beat = Math.floor((state.elapsed + 1e-9) / RAVE.beatSeconds);
      if (beat === lastBeat) return;
      lastBeat = beat;
      if (muted) return;
      tone(145, 0.17, 'sine', 0.9, 42); // kick
      const notes = [55, 65.41, 82.41, 73.42];
      tone(notes[Math.floor(beat / 4) % notes.length], 0.24, 'triangle', 0.32);
      if (beat % 2) tone(1400, 0.045, 'square', 0.045, 650);
      if (state.elapsed >= 16) tone(notes[beat % notes.length] * 8, 0.13, 'sine', 0.16);
      if (state.elapsed >= 32 && beat % 4 === 0) tone(660, 0.3, 'triangle', 0.13, 330);
    },
  };
}
