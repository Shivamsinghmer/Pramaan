import assert from 'node:assert/strict';
import { test } from 'node:test';

Object.assign(process.env, {
  SARVAM_API_KEY: 'test-key',
  SARVAM_ORG_ID: 'test-org',
  SARVAM_WORKSPACE_ID: 'test-workspace',
  SARVAM_AGENT_ID: 'test-agent',
});
const { createVoiceSession, voiceAgent } = await import('../server/sarvam.mjs');
const runtimePath = 'orgs/test-org/workspaces/test-workspace/apps/test-agent/url?interaction_type=call';
const url = new URL('/api/sarvam/' + runtimePath, 'https://pramaan.example');

test('passes only the configured agent to Sarvam and returns only the session fields', async t => {
  const signed = { url: 'wss://example.com/call?token=short-lived', reference_id: 'session-id' };
  const fetch = t.mock.method(globalThis, 'fetch', async (upstream, options) => {
    assert.equal(upstream, 'https://apps.sarvam.ai/api/app-runtime/' + runtimePath);
    assert.equal(options.headers['X-API-Key'], 'test-key');
    return Response.json({ ...signed, privateField: 'not for the browser' });
  });
  assert.deepEqual(voiceAgent, { org_id: 'test-org', workspace_id: 'test-workspace', app_id: 'test-agent' });
  assert.deepEqual(await createVoiceSession(url, { 'sec-fetch-site': 'same-origin' }), { status: 200, data: signed });
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal((await createVoiceSession(url, { 'sec-fetch-site': 'cross-site' })).status, 403);
  const chatUrl = new URL(url);
  chatUrl.searchParams.set('interaction_type', 'chat');
  assert.equal((await createVoiceSession(chatUrl, {})).status, 404);
  assert.equal(fetch.mock.callCount(), 1);
});

test('hides provider errors and rejects insecure or malformed session responses', async t => {
  const fetch = t.mock.method(globalThis, 'fetch');
  fetch.mock.mockImplementationOnce(async () => new Response('private provider detail', { status: 401 }));
  fetch.mock.mockImplementationOnce(async () => Response.json({ url: 'ws://example.com', reference_id: 'id' }), 1);
  assert.deepEqual(await createVoiceSession(url, {}), { status: 502, data: 'Sarvam could not start this call.' });
  assert.equal((await createVoiceSession(url, {})).status, 502);
});
