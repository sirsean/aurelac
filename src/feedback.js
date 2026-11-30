import { createRecordedAudio } from './recorded-audio.js';

const cues = {
  cut: { gain: 0.31, vibration: 9 },
  fold: { gain: 0.27, vibration: 8 },
  drag: { gain: 0.35, vibration: [12, 20, 12] },
  spray: { gain: 0.24, vibration: 6 },
  wipe: { gain: 0.24, vibration: 5 },
  release: { gain: 0.31, vibration: 16, accent: true },
  tear: { gain: 0.40, vibration: [23, 18, 19], accent: true },
  stone: { gain: 0.28, vibration: 7 },
  rupture: { gain: 0.42, vibration: [44, 24, 36], accent: true },
  case: { gain: 0.30, vibration: 14, accent: true },
  rim: { gain: 0.29, vibration: [8, 24, 6], accent: true },
  depart: { gain: 0.29, vibration: 14, accent: true },
  horn: { gain: 0.36, vibration: [65, 70, 70], accent: true },
  sale: { gain: 0.28, vibration: 13, accent: true },
  scan: { gain: 0.25, vibration: 10, accent: true },
  'lift-spot': { gain: 0.27, vibration: 12 },
  'lift-caught': { gain: 0.35, vibration: [28, 25, 42], accent: true },
  'pod-release': { gain: 0.31, vibration: 22, accent: true },
  'pod-ignition': { gain: 0.43, vibration: [30, 35, 50], accent: true },
  'pod-rattle': { gain: 0.26, vibration: 16, accent: true },
  'pod-impact': { gain: 0.44, vibration: [48, 40, 38], accent: true },
  'acid-leak': { gain: 0.31, vibration: [10, 16, 10], accent: true },
  'blister-out': { gain: 0.29, vibration: 16, accent: true },
  fazer: { gain: 0.25, vibration: 6, interval: 300 },
  'gear-fit': { gain: 0.28, vibration: 12 },
  'grip-snag': { gain: 0.25, vibration: [8, 19, 8] },
  'kit-load': { gain: 0.20, vibration: 5 },
  'ledger-stamp': { gain: 0.24, vibration: 8, accent: true },
  'lift-clear': { gain: 0.30, vibration: 14, accent: true },
  'pearl-ready': { gain: 0.29, vibration: 11, accent: true },
  'pearl-seat': { gain: 0.25, vibration: 10, accent: true },
  'pearl-stow': { gain: 0.25, vibration: 10, accent: true },
  'pod-dock': { gain: 0.42, vibration: [30, 28, 42], accent: true },
  'pump-empty': { gain: 0.24, vibration: [7, 22, 7], interval: 280, accent: true },
  'scan-hit': { gain: 0.31, vibration: [10, 24, 9], accent: true },
  'tool-pick': { gain: 0.19, vibration: 5 },
  'work-light': { gain: 0.24, vibration: 7 },
};

export function createFeedbackSettings(saved) {
  return { sound: saved?.sound !== false, haptics: saved?.haptics !== false };
}

export function createFeedback(settings) {
  let audio;
  let resuming;
  let scene;
  let ambience;
  const recorded = createRecordedAudio();
  const playedAt = new Map();
  let lastTime = -Infinity;

  function syncSound() {
    const silent = !settings.sound || document.hidden;
    recorded.mute(silent);
    if (!silent && scene && !ambience) {
      ambience = recorded.loop(scene);
      ambience?.mix(1);
    }
  }

  function setAmbience(name) {
    if (name === scene) return;
    ambience?.stop();
    ambience = null;
    scene = name;
    if (settings.sound) recorded.prepare(scene);
    syncSound();
  }

  if (settings.sound) recorded.prefetchEffects();
  document.addEventListener('visibilitychange', syncSound);

  function activate() {
    if (!settings.sound || !globalThis.AudioContext) return syncSound();
    try {
      if (!audio) {
        audio = new AudioContext();
        recorded.connect(audio);
      }
      if (audio.state !== 'running' && !resuming) {
        resuming = audio.resume().catch(() => {}).finally(() => { resuming = null; });
      }
    } catch { /* The physical cues remain available without Web Audio. */ }
    syncSound();
  }

  function play(cue) {
    if (!settings.sound && !settings.haptics) return;
    const now = performance.now();
    const { gain, vibration, accent, interval = 150 } = cues[cue];
    if (now - (playedAt.get(cue) ?? -Infinity) < interval || (!accent && now - lastTime < 38)) return;
    playedAt.set(cue, now);
    lastTime = now;
    if (settings.haptics && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(vibration);
    if (settings.sound && !document.hidden) recorded.play(cue, gain);
  }

  function cabin() {
    if (!settings.sound || !audio) return;
    const loop = recorded.loop('cabin');
    if (!loop) return;
    return {
      load(pressure) { loop.mix(0.2 + Math.round(pressure * 16) / 20); },
      quiet() { loop.mix(0); },
      stop: loop.stop,
    };
  }

  return { activate, play, cabin, setAmbience };
}
