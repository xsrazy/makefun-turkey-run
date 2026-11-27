// Tiny WebAudio sound effects, synthesised on the spot: no audio files, no network.
// The context is created on the first user gesture (browsers block audio before that);
// every call is guarded so a game without sound still plays fine.

let context = null;
let muted = false;

function audio() {
  if (muted) return null;
  try {
    if (context === null) context = new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === 'suspended') void context.resume();
    return context;
  } catch {
    return null;
  }
}

/** One short tone: an oscillator swept from `from` Hz to `to` Hz over `seconds`. */
function tone(from, to, seconds, type, gainValue, when = 0) {
  const ctx = audio();
  if (ctx === null) return;
  try {
    const start = ctx.currentTime + when;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + seconds);
    gain.gain.setValueAtTime(gainValue, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.02);
  } catch {
    // Sound is garnish: never let it break the game.
  }
}

/** A burst of filtered noise, for thuds and flutters. */
function noise(seconds, gainValue, frequency, when = 0) {
  const ctx = audio();
  if (ctx === null) return;
  try {
    const start = ctx.currentTime + when;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(start);
  } catch {
    // Sound is garnish: never let it break the game.
  }
}

export const sfx = {
  /** Warm the context up after a gesture so later sounds start instantly. */
  unlock() {
    audio();
  },
  toggleMute() {
    muted = !muted;
    return muted;
  },
  isMuted() {
    return muted;
  },
  jump() {
    tone(280, 620, 0.16, 'sine', 0.16);
  },
  dash() {
    noise(0.18, 0.12, 2400);
    tone(500, 1100, 0.14, 'sawtooth', 0.05);
  },
  corn() {
    tone(880, 880, 0.07, 'sine', 0.14);
    tone(1318, 1318, 0.12, 'sine', 0.12, 0.06);
  },
  feather() {
    tone(523, 523, 0.09, 'triangle', 0.14);
    tone(659, 659, 0.09, 'triangle', 0.14, 0.08);
    tone(784, 784, 0.09, 'triangle', 0.14, 0.16);
    tone(1046, 1046, 0.18, 'triangle', 0.14, 0.24);
  },
  pumpkin() {
    tone(392, 392, 0.1, 'triangle', 0.14);
    tone(523, 523, 0.14, 'triangle', 0.14, 0.09);
  },
  hit() {
    noise(0.22, 0.22, 700);
    tone(180, 60, 0.25, 'sawtooth', 0.16);
  },
  knife() {
    tone(1400, 300, 0.2, 'sawtooth', 0.05);
  },
  click() {
    tone(600, 600, 0.05, 'square', 0.06);
  },
  escaped() {
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((note, index) => tone(note, note, 0.22, 'triangle', 0.14, index * 0.11));
  },
  caught() {
    const notes = [392, 330, 262, 196];
    notes.forEach((note, index) => tone(note, note * 0.94, 0.3, 'sawtooth', 0.1, index * 0.16));
  },
};
