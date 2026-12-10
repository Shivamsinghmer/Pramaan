const echoTailMs = 180;
const drainGapMs = 350;
const maxDrainMs = 20_000;

// Continuous quiet background frames must not keep the microphone muted.
function hasSpeech(pcm, threshold = 0.01) {
  const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let energy = 0;
  for (let i = 0; i + 1 < pcm.byteLength; i += 2) energy += view.getInt16(i, true) ** 2;
  return energy > pcm.byteLength / 2 * (32768 * threshold) ** 2;
}

export function manageCallAudio(audio, onFirstSpeech) {
  let playbackEndsAt = 0;
  let callerUntil = 0;
  let receiving = true;
  let silence = new Uint8Array();

  return {
    start: send => audio.start((pcm, frames) => {
      if (!receiving) return;
      // Native echo cancellation runs first. Keep an ongoing sentence open through
      // short pauses even if Sarvam starts to respond before the caller finishes.
      const now = Date.now();
      if (hasSpeech(pcm, 0.025)) callerUntil = now + 550;
      if (now < callerUntil || now >= playbackEndsAt + echoTailMs) return send(pcm, frames);
      // Leave the audio clock running while keeping Pramaan's own voice out of the microphone feed.
      if (silence.length !== pcm.length) silence = new Uint8Array(pcm.length);
      return send(silence, frames);
    }),
    async output(pcm, rate = 16_000) {
      const durationMs = pcm.byteLength / 2 / rate * 1000;
      const scheduledEnd = Math.max(Date.now(), playbackEndsAt) + durationMs;
      const speaking = hasSpeech(pcm);
      if (speaking) playbackEndsAt = scheduledEnd;
      await audio.output(pcm, rate);
      if (speaking && onFirstSpeech) {
        onFirstSpeech();
        onFirstSpeech = undefined;
      }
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
