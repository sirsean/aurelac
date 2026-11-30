export async function observeRecordedAudio(page) {
  await page.addInitScript(() => {
    const downloaded = new WeakMap();
    const decoded = new WeakMap();
    const ready = new Set();
    const played = [];
    window.audioAudit = { ready, played };

    const read = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = async function (...args) {
      const data = await Reflect.apply(read, this, args);
      const name = this.url.match(/\/audio\/([^/?]+)\.mp3(?:\?|$)/)?.[1];
      if (name) downloaded.set(data, name);
      return data;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = async function (data, ...args) {
      const name = downloaded.get(data);
      const buffer = await Reflect.apply(decode, this, [data, ...args]);
      if (name) {
        decoded.set(buffer, name);
        ready.add(name);
      }
      return buffer;
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const name = decoded.get(this.buffer);
      if (!name) throw new Error('An audio source played without a bundled recording.');
      played.push(name);
      return Reflect.apply(start, this, args);
    };
    BaseAudioContext.prototype.createOscillator = () => { throw new Error('Unexpected runtime audio synthesis.'); };
  });

  return {
    ready: (...names) => page.waitForFunction((clips) => clips.every((name) => window.audioAudit.ready.has(name)), names),
    heard: (...names) => page.waitForFunction((clips) => clips.every((name) => window.audioAudit.played.includes(name)), names),
    played: () => page.evaluate(() => window.audioAudit.played),
  };
}
