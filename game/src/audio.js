// Small synthesised sounds (Web Audio, no files): a blip for a scan, a chime for a
// survey, a soft thud for a hit and a rising arpeggio for the win. Everything is
// guarded: a browser with no audio just plays silent.

let context = null;

function audioContext() {
  if (context) return context;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    context = new AudioContextClass();
  } catch {
    return null;
  }
  return context;
}

/** Call once from a user gesture so later sounds are allowed to play. */
export function unlockAudio() {
  const ctx = audioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

function tone(frequency, seconds, type, gainValue, delay = 0) {
  const ctx = audioContext();
  if (!ctx) return;
  try {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    const start = ctx.currentTime + delay;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainValue, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.05);
  } catch {
    // Sound is garnish: never let it break the game.
  }
}

export function playScanDone() {
  tone(660, 0.12, 'sine', 0.12);
  tone(990, 0.18, 'sine', 0.1, 0.09);
}

export function playSurveyDone() {
  tone(523, 0.14, 'triangle', 0.14);
  tone(659, 0.14, 'triangle', 0.14, 0.1);
  tone(784, 0.24, 'triangle', 0.14, 0.2);
}

export function playPickup() {
  tone(880, 0.1, 'sine', 0.1);
}

export function playHit() {
  tone(140, 0.22, 'sawtooth', 0.16);
}

export function playWin() {
  [523, 659, 784, 1047].forEach((frequency, index) => {
    tone(frequency, 0.3, 'triangle', 0.13, index * 0.13);
  });
}
