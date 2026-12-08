const sttKey = process.env.SARVAM_STT_API_KEY?.trim();
export const speechToTextConfigured = Boolean(sttKey);
const audioTypes = {
  ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', mp3: 'audio/mpeg',
  m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', webm: 'audio/webm',
};

export async function transcribeSpeech(audio, filename, signal) {
  const form = new FormData();
  form.set('file', new Blob([audio], { type: audioTypes[filename.split('.').at(-1)] }), filename);
  form.set('model', 'saaras:v4');
  form.set('mode', 'transcribe');
  form.set('language_code', 'unknown');

  const timeout = AbortSignal.timeout(15_000);
  const response = await fetch('https://api.sarvam.ai/speech-to-text', {
    method: 'POST',
    headers: { 'api-subscription-key': sttKey },
    body: form,
    redirect: 'error',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw Object.assign(new Error('Speech-to-Text request failed.'), { status: response.status });
  }
  const result = await response.json();
  return {
    text: typeof result.transcript === 'string' ? result.transcript.trim() : '',
    language: result.language_code === 'hi-IN' ? 'hi' : /^en(?:-|$)/i.test(result.language_code || '') ? 'en' : undefined,
  };
}
