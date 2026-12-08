import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import next from 'next';
import { serveApi, serveSarvamCallback } from './api.mjs';
import { runTelegram, deliverFollowups } from './telegram.mjs';

const env = process.env;
const hostname = env.HOST || '127.0.0.1';
const port = Number(env.PORT || 4173);
const dev = process.argv.includes('--dev');
const app = next({ dev, hostname, port });
await app.prepare();
const handlePage = app.getRequestHandler();

function sendError(response, status) {
  if (response.headersSent) return response.destroy();
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(status === 400 ? 'Invalid request.' : 'Pramaan is temporarily unavailable.'));
}

async function sendApi(handler, request, response) {
  try {
    const { method, headers } = request;
    const body = method !== 'GET' && method !== 'HEAD' ? Readable.toWeb(request) : undefined;
    // Only the loopback-bound Node preview can enable sample desk shortcuts.
    const localPreview = ['127.0.0.1','::1','localhost'].includes(hostname)
      && ['127.0.0.1','::1'].includes(request.socket.remoteAddress)
      && /^(?:localhost|127[.]0[.]0[.]1|\[::1\])(?::\d+)?$/i.test(headers.host || '')
      && !headers.forwarded && !headers['x-forwarded-for'] && !headers['x-forwarded-host'];
    const result = await handler(new Request(new URL(request.url, 'http://localhost'), {
      method, headers, body, duplex: 'half',
    }), {localPreview});
    const payload = Buffer.from(await result.arrayBuffer());
    response.writeHead(result.status, Object.fromEntries(result.headers));
    response.end(payload);
  } catch (error) {
    console.error('Pramaan HTTP adapter failed:', error.name);
    sendError(response, 500);
  }
}

const server = createServer(async (request, response) => {
  let pathname;
  try {
    pathname = new URL(request.url, 'http://localhost').pathname;
  } catch {
    return sendError(response, 400);
  }
  if (pathname.startsWith('/api/')) return sendApi(serveApi, request, response);
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');
  try {
    await handlePage(request, response);
  } catch (error) {
    console.error('Pramaan page failed:', error.name);
    sendError(response, 500);
  }
});
if (dev) server.on('upgrade', app.getUpgradeHandler());

const telegram = new AbortController();
server.on('close', () => telegram.abort());
if (env.PRAMAAN_SARVAM_CALLBACK_PORT) {
  const callbackPort = Number(env.PRAMAAN_SARVAM_CALLBACK_PORT);
  if (!Number.isInteger(callbackPort) || callbackPort < 1 || callbackPort > 65535 || callbackPort === port) {
    throw new Error('Set a separate, valid PRAMAAN_SARVAM_CALLBACK_PORT.');
  }
  const callbackServer = createServer((request, response) => void sendApi(serveSarvamCallback, request, response));
  callbackServer.listen(callbackPort, '127.0.0.1', () => console.log(`Sarvam callbacks are listening on loopback port ${callbackPort}.`));
  server.on('close', () => callbackServer.close());
}
server.listen(port, hostname, () => {
  console.log(`Pramaan is running at http://${hostname}:${port}`);
  void runTelegram(telegram.signal);
  if (env.PRAMAAN_FOLLOWUPS !== 'off') {
    const tick = () => deliverFollowups().catch(()=>console.warn('Follow-up sweep failed.'));
    const timer = setInterval(tick, 15*60_000);
    timer.unref();
    server.on('close',()=>clearInterval(timer));
    void tick();
  }
});
