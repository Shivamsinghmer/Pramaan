const echoTailMs = 180;
const drainGapMs = 350;
const maxDrainMs = 20_000;

export function manageCallAudio(audio) {
  let playbackEndsAt = 0;
  let receiving = true;
  let silence = new Uint8Array();

  return {
    start: send => audio.start((pcm, frames) => {
      if (!receiving) return;
      if (Date.now() >= playbackEndsAt + echoTailMs) return send(pcm, frames);
      // Leave the audio clock running while keeping Pramaan's own voice out of the microphone feed.
      if (silence.length !== pcm.length) silence = new Uint8Array(pcm.length);
      return send(silence, frames);
    }),
    async output(pcm, rate = 16_000) {
      const durationMs = pcm.byteLength / 2 / rate * 1000;
      const scheduledEnd = Math.max(Date.now(), playbackEndsAt) + durationMs;
      playbackEndsAt = scheduledEnd;
      await audio.output(pcm, rate);
    },
    interrupt() {
      playbackEndsAt = 0;
      audio.interrupt();
    },
    stop() {
      receiving = false;
      playbackEndsAt = 0;
      return audio.stop();
    },
    async finishPlayback() {
      receiving = false;
      // Sarvam can signal the end before the SDK has delivered every queued audio chunk.
      const start = Date.now();
      const deadline = start + maxDrainMs;
      let waitUntil = Math.min(deadline, Math.max(start, playbackEndsAt) + drainGapMs);
      while (Date.now() < waitUntil) {
        await new Promise(resolve => setTimeout(resolve, waitUntil - Date.now()));
        waitUntil = Math.min(deadline, Math.max(start, playbackEndsAt) + drainGapMs);
      }
    },
  };
}
