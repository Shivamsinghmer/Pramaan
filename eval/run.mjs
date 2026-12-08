import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { cases as workflowCases } from './cases.mjs';
import { triageCases } from './triage-cases.mjs';

const cases = [...workflowCases, ...triageCases];

const { values: options } = parseArgs({
  options: { json: { type: 'boolean' }, case: { type: 'string' }, list: { type: 'boolean' } },
});
if (options.list) {
  console.log(cases.map(({ id, title }) => id + '  ' + title).join('\n'));
  process.exit(0);
}
const selected = options.case ? cases.filter(item => item.id === options.case) : cases;
if (!selected.length) throw new Error('Unknown case. Run npm run eval -- --list.');

const intakes = 'local-eval-intake';
const statuses = 'local-eval-status';
const webhook = 'local-eval-webhook';
const runtimePath = '/orgs/eval-org/workspaces/eval-workspace/apps/eval-agent/url?interaction_type=call';
const baselineFetch = globalThis.fetch;
const tempRoot = resolve(tmpdir());
const tempPrefix = 'pramaan-eval-';
const sandbox = resolve(await mkdtemp(join(tempRoot, tempPrefix)));
assert.equal(dirname(sandbox), tempRoot);
assert.ok(basename(sandbox).startsWith(tempPrefix));
Object.assign(process.env, {
  PRAMAAN_DATA_DIR: sandbox,
  DATABASE_URL: '',
  OPENAI_API_KEY: '',
  PRAMAAN_SARVAM_CALLBACK_PORT: '',
  PRAMAAN_VOICE_INTAKE_TOKEN: intakes,
  PRAMAAN_VOICE_STATUS_TOKEN: statuses,
  PRAMAAN_TRACKING_PIN_KEY: 'synthetic-tracking-key',
  TELEGRAM_MODE: 'webhook',
  TELEGRAM_BOT_USERNAME: 'PramaanEvalBot',
  TELEGRAM_BOT_TOKEN: '123456789:synthetic_telegram_token',
  TELEGRAM_WEBHOOK_SECRET: webhook,
  VERCEL_PROJECT_PRODUCTION_URL: 'pramaan.example',
  SARVAM_STT_API_KEY: 'synthetic-stt-key',
  SARVAM_API_KEY: 'synthetic-runtime-key',
  SARVAM_ORG_ID: 'eval-org',
  SARVAM_WORKSPACE_ID: 'eval-workspace',
  SARVAM_AGENT_ID: 'eval-agent',
  LANGCHAIN_TRACING_V2: 'false',
  LANGSMITH_TRACING: 'false',
  LANGCHAIN_API_KEY: '',
  LANGSMITH_API_KEY: '',
});

function simulateProviders() {
  const mediaFixtures = new Map();
  const operations = [];
  const unexpected = [];
  let sessionReply = { url: 'wss://eval.invalid/short-lived', reference_id: 'eval-call', private_provider_field: 'not for browser' };

  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.hostname === 'api.telegram.org' && /\/getFile$/.test(url.pathname)) {
      const { file_id: id } = JSON.parse(init.body);
      if (mediaFixtures.has(id)) {
        operations.push('telegram.getFile');
        return Response.json({ ok: true, result: { file_path: 'voice/' + id + '.oga', file_size: id.length } });
      }
    }
    if (url.hostname === 'api.telegram.org' && url.pathname.includes('/voice/')) {
      const id = url.pathname.split('/').at(-1).replace(/\.oga$/, '');
      if (mediaFixtures.has(id)) {
        operations.push('telegram.download');
        return new Response(new TextEncoder().encode(id), { headers: { 'Content-Type': 'audio/ogg' } });
      }
    }
    if (url.hostname === 'api.sarvam.ai' && url.pathname === '/speech-to-text' && init.body instanceof FormData) {
      const file = init.body.get('file');
      const media = file instanceof Blob ? mediaFixtures.get(await file.text()) : undefined;
      if (media) {
        operations.push('sarvam.transcribe');
        assert.equal(init.body.get('mode'), 'transcribe');
        assert.equal(init.body.get('language_code'), 'unknown');
        assert.equal(file.type, 'audio/ogg');
        return media.status
          ? new Response(null, { status: media.status })
          : Response.json({ transcript: media.text, language_code: media.language });
      }
    }
    if (url.hostname === 'apps.sarvam.ai' && url.pathname + url.search === '/api/app-runtime' + runtimePath) {
      operations.push('sarvam.start');
      assert.equal(new Headers(init.headers).get('x-api-key'), 'synthetic-runtime-key');
      return Response.json(sessionReply);
    }
    unexpected.push(url.hostname);
    throw new Error('Unmocked network request in isolated eval.');
  };

  return {
    operations,
    unexpected,
    media(id, text, language, options = {}) {
      mediaFixtures.set(id, { text, language, status: options.status });
      return { voice: { file_id: id, duration: options.duration ?? 5, file_size: id.length } };
    },
    setSessionReply(value) { sessionReply = value; },
  };
}

let db;
const results = [];
try {
  const { serveApi } = await import('../server/api.mjs');
  ({ store: db } = await import('../server/store.mjs'));
  const query = async (sql, params) => (await db.query(sql, params)).rows;
  async function call(path, payload, headers = {}) {
    const method = payload === undefined ? 'GET' : 'POST';
    const request = new Request('http://pramaan.eval' + path, {
      method,
      headers: payload === undefined ? headers : { 'content-type': 'application/json', ...headers },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    const response = await serveApi(request);
    return { status: response.status, body: await response.json() };
  }
  const complaints = () => query('SELECT id, data FROM pramaan_complaints ORDER BY id');
  const sessions = () => query('SELECT id, data FROM pramaan_sessions ORDER BY id');
  const replies = () => query('SELECT session, id, data FROM pramaan_replies ORDER BY session, id');
  const receipts = () => query('SELECT interaction_id, reference, complaint_id FROM pramaan_voice_receipts ORDER BY interaction_id');

  for (const { id, title, run } of selected) {
    await db.query('TRUNCATE pramaan_complaints, pramaan_sessions, pramaan_replies CASCADE');
    assert.equal((await complaints()).length, 0, 'isolation: complaint table must begin empty');
    assert.equal((await sessions()).length, 0, 'isolation: session table must begin empty');
    assert.equal((await receipts()).length, 0, 'isolation: receipt table must begin empty');
    const stub = simulateProviders();
    const fixture = {
      ...stub, call, query, complaints, sessions, replies, receipts,
      web(session = randomUUID()) {
        return async (payload, requestId = randomUUID()) => {
          const result = await call('/api/chat', { session, requestId, ...(typeof payload === 'string' ? { message: payload } : payload) });
          assert.equal(result.status, 200);
          return result.body;
        };
      },
      telegram(chatId = 4001, type = 'private') {
        let updateId = 0;
        return async (payload, update_id = ++updateId) => {
          const result = await call('/api/telegram', {
            update_id,
            message: {
              chat: { id: chatId, type },
              ...(typeof payload === 'string' ? { text: payload } : payload),
            },
          }, { 'x-telegram-bot-api-secret-token': webhook });
          assert.equal(result.status, 200);
          return result.body;
        };
      },
      voice(action, payload, token = action === 'status' ? statuses : intakes) {
        return call('/api/integrations/sarvam/' + action, payload, { authorization: 'Bearer ' + token });
      },
      startCall(headers = { 'sec-fetch-site': 'same-origin' }) {
        return call('/api/sarvam' + runtimePath, undefined, headers);
      },
    };
    const start = performance.now();
    let scored;
    try {
      const evidence = await run(fixture);
      scored = { result: 'pass', evidence };
    } catch (error) {
      scored = { result: error.code === 'ERR_ASSERTION' ? 'fail' : 'invalid', reason: error.message };
    }
    if (stub.unexpected.length) scored = { result: 'invalid', reason: 'Unmocked provider request: ' + stub.unexpected.join(', ') };
    const record = {
      id, title, ...scored,
      state: { complaints: (await complaints()).length, receipts: (await receipts()).length, sessions: (await sessions()).length, replies: (await replies()).length },
      operations: stub.operations, durationMs: Math.round(performance.now() - start),
    };
    results.push(record);
    if (!options.json) {
      console.log(record.result.toUpperCase() + '  ' + id + '  ' + title);
      if (record.evidence) console.log('      ' + JSON.stringify(record.evidence));
      if (record.reason) console.log('      ' + record.reason);
    }
  }
} finally {
  globalThis.fetch = baselineFetch;
  try { await db?.close(); }
  finally {
    assert.equal(dirname(sandbox), tempRoot);
    assert.ok(basename(sandbox).startsWith(tempPrefix));
    await rm(sandbox, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

const passed = results.filter(item => item.result === 'pass').length;
const failed = results.filter(item => item.result === 'fail').length;
const invalid = results.filter(item => item.result === 'invalid').length;
if (options.json) console.log(JSON.stringify({ passed, failed, invalid, cases: results }, null, 2));
else console.log('\n' + passed + '/' + results.length + ' passed · ' + failed + ' failed · ' + invalid + ' invalid');
if (failed || invalid) process.exitCode = 1;
