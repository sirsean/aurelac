const cues = {
  cut: { duration: 0.105, frequency: 1880, tail: 720, gain: 0.16, vibration: 9 },
  fold: { duration: 0.064, frequency: 1120, tail: 840, gain: 0.12, vibration: 8 },
  drag: { duration: 0.18, frequency: 480, tail: 335, gain: 0.20, vibration: [12, 20, 12] },
  spray: { duration: 0.17, frequency: 3150, tail: 2240, gain: 0.09, vibration: 6 },
  wipe: { duration: 0.11, frequency: 660, tail: 480, gain: 0.09, vibration: 5 },
  release: { duration: 0.12, frequency: 950, tail: 490, gain: 0.16, vibration: 16, accent: true },
  tear: { duration: 0.2, frequency: 1380, tail: 480, gain: 0.25, vibration: [23, 18, 19], accent: true },
  stone: { duration: 0.12, frequency: 2240, tail: 1720, gain: 0.13, vibration: 7 },
  rupture: { duration: 0.9, frequency: 1180, tail: 410, gain: 0.27, vibration: [44, 24, 36], accent: true },
  case: { duration: 0.07, frequency: 620, tail: 290, gain: 0.15, vibration: 14, accent: true },
  rim: { duration: 0.09, frequency: 1450, tail: 810, gain: 0.14, vibration: [8, 24, 6], accent: true },
  depart: { duration: 0.32, frequency: 495, tail: 250, gain: 0.14, vibration: 14, accent: true, pitch: 118 },
  horn: { duration: 0.76, frequency: 640, tail: 420, gain: 0.21, vibration: [65, 70, 70], accent: true, pitch: 228 },
  sale: { duration: 0.23, frequency: 2460, tail: 1610, gain: 0.13, vibration: 13, accent: true, pitch: 560 },
  scan: { duration: 0.21, frequency: 1320, tail: 1960, gain: 0.10, vibration: 10, accent: true, pitch: 710 },
  'lift-spot': { duration: 0.14, frequency: 940, tail: 630, gain: 0.12, vibration: 12, pitch: 284 },
  'lift-caught': { duration: 0.44, frequency: 820, tail: 220, gain: 0.20, vibration: [28, 25, 42], accent: true, pitch: 132 },
  'pod-release': { duration: 0.42, frequency: 1180, tail: 270, gain: 0.16, vibration: 22, accent: true, pitch: 96 },
  'pod-ignition': { duration: 0.84, frequency: 470, tail: 145, gain: 0.28, vibration: [30, 35, 50], accent: true, pitch: 76 },
  'pod-rattle': { duration: 0.18, frequency: 1290, tail: 560, gain: 0.11, vibration: 16, accent: true },
  'pod-impact': { duration: 0.57, frequency: 400, tail: 105, gain: 0.29, vibration: [48, 40, 38], accent: true, pitch: 60 },
};
const longestCue = Math.max(...Object.values(cues).map(({ duration }) => duration));

export function createFeedbackSettings(saved) {
  return { sound: saved?.sound !== false, haptics: saved?.haptics !== false };
}

export function createFeedback(settings) {
  let audio;
  let noise;
  let resuming;
  const playedAt = new Map();
  let lastTime = -Infinity;

  function activate() {
    if (!settings.sound || !globalThis.AudioContext) return;
    try {
      if (!audio) {
        audio = new AudioContext();
        noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * longestCue), audio.sampleRate);
        const samples = noise.getChannelData(0);
        for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
      }
      if (audio.state !== 'running' && !resuming) {
        resuming = audio.resume().catch(() => {}).finally(() => { resuming = null; });
      }
    } catch { /* The physical cues remain available without Web Audio. */ }
  }

  function play(cue) {
    if (!settings.sound && !settings.haptics) return;
    const now = performance.now();
    const { duration, frequency, tail, gain, vibration, accent, pitch } = cues[cue];
    if (now - (playedAt.get(cue) ?? -Infinity) < 150 || (!accent && now - lastTime < 38)) return;
    playedAt.set(cue, now);
    lastTime = now;
    if (settings.haptics && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(vibration);
    if (!settings.sound || audio?.state !== 'running') return;

    const start = audio.currentTime;
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const envelope = audio.createGain();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(frequency, start);
    filter.frequency.exponentialRampToValueAtTime(tail, start + duration);
    envelope.gain.setValueAtTime(0.001, start);
    envelope.gain.linearRampToValueAtTime(gain, start + (accent ? 0.005 : 0.009));
    envelope.gain.exponentialRampToValueAtTime(gain * 0.34, start + duration * 0.36);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
    source.connect(filter).connect(envelope).connect(audio.destination);
    source.start(start);
    source.stop(start + duration);
    if (pitch) {
      const tone = audio.createOscillator();
      const level = audio.createGain();
      tone.type = 'triangle';
      tone.frequency.setValueAtTime(pitch, start);
      tone.frequency.exponentialRampToValueAtTime(pitch * (cue === 'sale' ? 1.5 : 0.92), start + duration * 0.32);
      level.gain.setValueAtTime(0.001, start);
      level.gain.linearRampToValueAtTime(gain * 0.3, start + 0.025);
      level.gain.exponentialRampToValueAtTime(0.001, start + duration);
      tone.connect(level).connect(audio.destination);
      tone.start(start);
      tone.stop(start + duration);
    }
  }

  function cabin() {
    if (!settings.sound || !audio || !noise) return;
    const source = audio.createBufferSource();
    const wind = audio.createBiquadFilter();
    const engine = audio.createOscillator();
    const engineLevel = audio.createGain();
    const output = audio.createGain();
    source.buffer = noise;
    source.loop = true;
    wind.type = 'lowpass';
    wind.Q.value = 0.8;
    engine.type = 'triangle';
    engineLevel.gain.value = 0.29;
    output.gain.value = 0;
    source.connect(wind).connect(output);
    engine.connect(engineLevel).connect(output).connect(audio.destination);
    source.start();
    engine.start();
    let lastUpdate = -Infinity;

    return {
      load(pressure, elapsed) {
        if (elapsed - lastUpdate < 0.07) return;
        lastUpdate = elapsed;
        const time = audio.currentTime;
        output.gain.setTargetAtTime(settings.sound ? 0.045 + pressure * 0.23 : 0, time, 0.065);
        wind.frequency.setTargetAtTime(130 + pressure * 1590, time, 0.085);
        engine.frequency.setTargetAtTime(42 + pressure * 39 + Math.sin(elapsed * 14) * 3, time, 0.045);
      },
      quiet() {
        lastUpdate = -Infinity;
        output.gain.setTargetAtTime(0, audio.currentTime, 0.035);
      },
      stop() {
        const time = audio.currentTime;
        output.gain.cancelScheduledValues(time);
        output.gain.setTargetAtTime(0, time, 0.035);
        source.stop(time + 0.2);
        engine.stop(time + 0.2);
      },
    };
  }

  return { activate, play, cabin };
}
