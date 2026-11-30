import library from './audio-library.json' with { type: 'json' };

const levels = { freighter: 0.19, port: 0.16, field: 0.23, bench: 0.14, cabin: 0.27 };
const effects = library.filter((name) => !Object.hasOwn(levels, name));
const files = new Set(library);

export function createRecordedAudio() {
  const downloads = new Map();
  const decoded = new Map();
  const pending = new Map();
  const playing = new Map();
  let context;
  let output;
  let muted = false;

  function prepare(name) {
    if (!files.has(name) || decoded.has(name)) return;
    if (!downloads.has(name)) downloads.set(name, fetch(`/audio/${name}.mp3`).then((response) => {
      if (response.ok && response.headers.get('content-type')?.startsWith('audio/')) return response.arrayBuffer();
    }).catch(() => {}));
    return downloads.get(name);
  }

  function decode(name) {
    if (!files.has(name)) return;
    if (decoded.has(name)) return Promise.resolve(decoded.get(name));
    if (!pending.has(name)) pending.set(name, prepare(name).then(async (data) => {
      if (data) decoded.set(name, await context.decodeAudioData(data));
      return decoded.get(name);
    }).catch(() => {}).finally(() => {
      downloads.delete(name);
      pending.delete(name);
    }));
    return pending.get(name);
  }

  function connect(audio) {
    if (context || !files.size) return;
    context = audio;
    output = audio.createGain();
    output.gain.value = muted ? 0 : 1;
    output.connect(audio.destination);
    for (const name of effects) decode(name);
  }

  function prefetchEffects() {
    for (const name of effects) prepare(name);
  }

  function play(name, gain) {
    if (!context || muted || !files.has(name)) return;
    function start(buffer) {
      if (muted) return;
      const source = context.createBufferSource();
      const level = context.createGain();
      const time = context.currentTime;
      const previous = playing.get(name);
      if (previous && time + 0.04 < previous.end) {
        previous.level.gain.cancelScheduledValues(time);
        previous.level.gain.setTargetAtTime(0, time, 0.012);
        previous.source.stop(time + 0.06);
      }
      const length = buffer.duration;
      source.buffer = buffer;
      level.gain.setValueAtTime(gain, time);
      level.gain.setValueAtTime(gain, time + length - Math.min(0.05, length / 2));
      level.gain.linearRampToValueAtTime(0, time + length);
      source.connect(level).connect(output);
      const entry = { source, level, end: time + length };
      playing.set(name, entry);
      source.onended = () => {
        level.disconnect();
        if (playing.get(name) === entry) playing.delete(name);
      };
      source.start(time);
    }

    const buffer = decoded.get(name);
    if (buffer) start(buffer);
    else {
      const until = performance.now() + 120;
      decode(name).then((buffer) => { if (buffer && performance.now() <= until) start(buffer); });
    }
  }

  function loop(name) {
    if (!context || !files.has(name)) return;
    const level = context.createGain();
    level.gain.value = 0;
    level.connect(output);
    let source;
    let stopped = false;
    let lastMix;

    decode(name).then((buffer) => {
      if (stopped || !buffer) return;
      source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(level);
      source.start();
    });

    function mix(value) {
      if (stopped || value === lastMix) return;
      lastMix = value;
      level.gain.setTargetAtTime(levels[name] * value, context.currentTime, 0.14);
    }

    return {
      mix,
      stop() {
        if (stopped) return;
        mix(0);
        stopped = true;
        if (source) {
          source.onended = () => level.disconnect();
          source.stop(context.currentTime + 0.55);
        } else level.disconnect();
      },
    };
  }

  function mute(silent) {
    if (silent === muted) return;
    muted = silent;
    if (output) output.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, 0.025);
  }

  return { prepare, prefetchEffects, connect, play, loop, mute };
}
