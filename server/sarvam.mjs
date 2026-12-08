const { SARVAM_API_KEY, SARVAM_ORG_ID, SARVAM_WORKSPACE_ID, SARVAM_AGENT_ID } = process.env;
const ids = [SARVAM_ORG_ID, SARVAM_WORKSPACE_ID, SARVAM_AGENT_ID];
const configured = Boolean(SARVAM_API_KEY) && ids.every(id => id && /^[\w-]+$/.test(id));

export const voiceAgent = configured ? {
  org_id: SARVAM_ORG_ID,
  workspace_id: SARVAM_WORKSPACE_ID,
  app_id: SARVAM_AGENT_ID,
} : null;

const route = configured ? `orgs/${ids[0]}/workspaces/${ids[1]}/apps/${ids[2]}/url` : '';
let started = 0;
let windowEnds = 0;

export async function createVoiceSession(url, headers) {
  if (!voiceAgent || url.pathname !== '/api/sarvam/' + route || url.search !== '?interaction_type=call') {
    return { status: 404, data: 'Sarvam voice session is unavailable.' };
  }
  if (headers['sec-fetch-site'] && headers['sec-fetch-site'] !== 'same-origin') {
    return { status: 403, data: 'Open Pramaan to begin a call.' };
  }

  const now = Date.now();
  if (now >= windowEnds) {
    started = 0;
    windowEnds = now + 60_000;
  }
  if (started >= 30) return { status: 429, data: 'Too many calls started. Try again in a minute.' };
  started++;

  try {
    const response = await fetch(`https://apps.sarvam.ai/api/app-runtime/${route}?interaction_type=call`, {
      headers: { 'X-API-Key': SARVAM_API_KEY },
      redirect: 'error',
      signal: AbortSignal.timeout(9000),
    });
    if (response.status === 429) return { status: 429, data: 'Sarvam is busy. Try again in a minute.' };
    if (!response.ok) return { status: 502, data: 'Sarvam could not start this call.' };
    const { url: signedUrl, reference_id } = await response.json();
    if (typeof signedUrl !== 'string' || new URL(signedUrl).protocol !== 'wss:' || typeof reference_id !== 'string' || !reference_id) {
      return { status: 502, data: 'Sarvam did not return a valid call session.' };
    }
    return { status: 200, data: { url: signedUrl, reference_id } };
  } catch {
    return { status: 502, data: 'Could not reach Sarvam to start this call.' };
  }
}
