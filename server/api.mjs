import {saveCallback} from './callback-contact.mjs';
import {receivePhoneResult} from './phone-followups.mjs';
import {validLanguage} from '../shared/chat-languages.mjs';
import { timingSafeEqual } from 'node:crypto';
import { complaintUpdate, registerComplaint, requestPriority, sendTurn, voiceDigits, voiceFilingSaved } from './complaints.mjs';
import { createVoiceSession, voiceAgent } from './sarvam.mjs';
import { sarvamComplaintResponse } from './sarvam-complaints.mjs';
import { speechToTextConfigured } from './sarvam-stt.mjs';
import { telegramLink, telegramMode, telegramReceipts, telegramResponse } from './telegram.mjs';
import { issueTelegramReceipt } from './telegram-receipts.mjs';
import { staffAction, demoDirectory } from './staff.mjs';
import { deliverFollowups,deliverReceipts } from './telegram.mjs';
import { webInbox } from './followups.mjs';
import { store } from './store.mjs';

const env = process.env;
const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const bodyLimit = 32_768;
const sarvamActions = new Map([
  ['/api/integrations/sarvam/review', 'review'],
  ['/api/integrations/sarvam/file', 'file'],
  ['/api/integrations/sarvam/status', 'status'],
]);

function embedUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function json(status, data) {
  return Response.json(data, { status, headers: {
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
  } });
}

function fail(status, message) {
  return Object.assign(new Error(message), { status });
}

async function getBody(request, limit=bodyLimit) {
  const chunks = [];
  let bytes = 0;
  if (request.body) {
    for await (const chunk of request.body) {
      bytes += chunk.byteLength;
      if (bytes > limit) throw fail(413, 'The message is too large.');
      chunks.push(chunk);
    }
  }
  try {
    const payload = JSON.parse(Buffer.concat(chunks));
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error();
    return payload;
  } catch {
    throw fail(400, 'Expected a JSON object.');
  }
}

function matchesSecret(provided, configured) {
  if (!configured || typeof provided !== 'string') return false;
  const actual = Buffer.from(provided);
  const expected = Buffer.from(configured);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function validText(value, length) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= length;
}

async function telegramReply(request) {
  if (!telegramLink || telegramMode !== 'webhook') throw fail(404, 'Telegram webhook is unavailable.');
  if (!matchesSecret(request.headers.get('x-telegram-bot-api-secret-token'), env.TELEGRAM_WEBHOOK_SECRET)) throw fail(401, 'Unauthorized.');
  const reply = await telegramResponse(await getBody(request));
  return json(200, reply ? { method: 'sendMessage', ...reply } : { ok: true });
}

export async function serveSarvamCallback(request) {
  try {
    const { pathname, search } = new URL(request.url);
    const action = request.method === 'POST' && !search && sarvamActions.get(pathname);
    if (!action) throw fail(404, 'Endpoint not found.');
    const token = action === 'status' ? env.PRAMAAN_VOICE_STATUS_TOKEN : env.PRAMAAN_VOICE_INTAKE_TOKEN;
    if (!token || !matchesSecret(request.headers.get('authorization'), 'Bearer ' + token)) throw fail(401, 'Unauthorized.');
    const { status, data } = await sarvamComplaintResponse(action, await getBody(request));
    if (action==='file' && status===200 && data.reference)
      await deliverReceipts(data.reference).catch(()=>console.warn('Telegram receipt delivery deferred.'));
    return json(status, data);
  } catch (error) {
    const status = error.status || 500;
    if (status === 500) console.error('Sarvam complaint callback failed:', error.name);
    return json(status, { error: status === 500 ? 'Pramaan is temporarily unavailable.' : error.message });
  }
}

export async function serveApi(request, {localPreview = false} = {}) {
  try {
    const url = new URL(request.url);
    const { pathname } = url;
    const { method } = request;
    if (method === 'POST' && pathname === '/api/integrations/vapi/inbound') {
      const secret = env.VAPI_INBOUND_SECRET;
      const numberId = env.VAPI_PHONE_NUMBER_ID;
      const destination = env.SARVAM_INBOUND_SIP_URI;
      // Never use a caller-supplied transfer target or accept a browser session URL.
      if (!secret || secret.length < 32 || !uuid.test(numberId || '') ||
          !/^sip:\+?[1-9]\d{6,14}@15\.206\.201\.21:5060$/.test(destination || '')) {
        throw fail(503, 'Inbound calling is not configured.');
      }
      if (!matchesSecret(request.headers.get('authorization'), 'Bearer ' + secret)) throw fail(401, 'Unauthorized.');
      const {message} = await getBody(request);
      if (!message?.type) throw fail(400, 'Invalid event.');
      if (message.type !== 'assistant-request') return json(200, {});
      const call = message.call;
      if (call?.type !== 'inboundPhoneCall' || (call.phoneNumberId ?? message.phoneNumber?.id) !== numberId ||
          (message.phoneNumber?.id && message.phoneNumber.id !== numberId)) throw fail(403, 'Unexpected call.');
      return json(200, {destination:{type:'sip',sipUri:destination,message:''}});
    }
    if (method === 'GET' && pathname === '/api/staff/demo-keys') {
      return json(200, demoDirectory(localPreview).map(({label,key})=>({label,key})));
    }
    if (method === 'POST' && pathname === '/api/staff') {
      const body=await getBody(request,3000000);
      const result=await staffAction(request.headers,body,localPreview);
      const completionPosted=body.action==='request' && body.kind==='status' && body.proposed==='Awaiting confirmation';
      const legacyApproval=body.action==='decide' && body.state==='approved' && result.requests?.some(r=>r.id===body.id && r.proposed==='Awaiting confirmation');
      if (!result.user?.demo && (completionPosted || legacyApproval)) {
        await deliverFollowups(body.complaint).catch(()=>console.warn('Verification delivery deferred.'));
      }
      return json(200,result);
    }
    if (method === 'GET' && pathname === '/api/followups') {
      if (!env.CRON_SECRET || !matchesSecret(request.headers.get('authorization'),'Bearer '+env.CRON_SECRET)) throw fail(401,'Unauthorized.');
      await store.query('DELETE FROM pramaan_draft_photos WHERE expires <= $1',[Date.now()]);
      return json(200,await deliverFollowups());
    }
    if (method === 'POST' && pathname === '/api/priority') {
      const {sessions,reference,reason}=await getBody(request);
      if (!Array.isArray(sessions) || sessions.length>50 || !sessions.every(s=>typeof s==='string' && uuid.test(s)) ||
        typeof reference!=='string' || !/^(?:PRM-[A-F\d]{16}|\d{8})$/.test(reference) || typeof reason!=='string' || reason.length>600)
        throw fail(400,'Invalid review request.');
      return json(200,await requestPriority(reference,reason,sessions.map(s=>'web:'+s)));
    }
    if (method === 'POST' && pathname === '/api/inbox') {
      const {sessions,code,value,detail}=await getBody(request);
      if (!Array.isArray(sessions) || sessions.length>50 || !sessions.every(s=>typeof s==='string' && uuid.test(s)) ||
        (code !== undefined && (typeof code!=='string' || !/^[a-f0-9]{10}$/.test(code) || typeof value!=='string'))) throw fail(400,'Invalid response.');
      return json(200,await webInbox(sessions,code,value,Date.now(),detail));
    }
    if (method==='POST' && pathname==='/api/integrations/sarvam/followup-result') {
      const accepted=await receivePhoneResult(await getBody(request,512*1024));
      return json(accepted?200:403,{accepted});
    }
    if (!env.PRAMAAN_SARVAM_CALLBACK_PORT && method === 'POST' && sarvamActions.has(pathname)) {
      return await serveSarvamCallback(request);
    }
    if (method === 'GET' && pathname === '/api/config') return json(200, {
      telegram: telegramLink,
      whatsapp: /^\d{8,15}$/.test(env.WHATSAPP_NUMBER || '') ? 'https://wa.me/' + env.WHATSAPP_NUMBER : null,
      voiceAgent, voice: embedUrl(env.SARVAM_VOICE_EMBED_URL), chat: embedUrl(env.SARVAM_CHAT_EMBED_URL),
      telegramVoiceNotes: Boolean(telegramLink && speechToTextConfigured),
      telegramReceipts,
    });
    if (method === 'POST' && pathname === '/api/sarvam/filing-check') {
      const site = request.headers.get('sec-fetch-site');
      if (site && site !== 'same-origin') throw fail(403, 'Open Pramaan to check a call.');
      const { interactionId } = await getBody(request, 512);
      if (typeof interactionId !== 'string' || !/^[\w:/.-]{20,200}$/.test(interactionId)) throw fail(400, 'Invalid call identifier.');
      // This endpoint cannot recover a PIN, tracking number, or resident details.
      return json(200, { saved: await voiceFilingSaved(interactionId) });
    }
    if (method === 'GET' && pathname.startsWith('/api/sarvam/')) {
      const { status, data } = await createVoiceSession(url, Object.fromEntries(request.headers));
      return json(status, data);
    }
    if (method==='POST' && pathname==='/api/chat/callback') {
      const site=request.headers.get('sec-fetch-site');
      if(site&&site!=='same-origin')throw fail(403,'Open the complaint on Pramaan.');
      const {session,reference,phone,consent}=await getBody(request,1024);
      if(typeof session!=='string'||!uuid.test(session)||typeof reference!=='string'||!/^(?:PRM-[A-F0-9]{16}|\d{8})$/.test(reference)
        || (phone===null?consent!==false:typeof phone!=='string'||consent!==true))throw fail(400,'Check the callback request.');
      return json(200,await saveCallback(session,reference,phone));
    }
    if (method === 'POST' && pathname === '/api/chat/photo') {
      const site=request.headers.get('sec-fetch-site');
      if (site && site!=='same-origin') throw fail(403,'Open Pramaan to attach a photo.');
      const {session,requestId,photo,begin=false,language}=await getBody(request,2800000);
      if (typeof begin!=='boolean'|| (language!==undefined&&!validLanguage(language)) || typeof session!=='string' || !uuid.test(session) || typeof requestId!=='string' || !uuid.test(requestId) ||
          (photo!==null && (typeof photo!=='string' || !/^[A-Za-z0-9+/]+=*$/.test(photo)))) throw fail(400,'Invalid photo request.');
      return json(200,await sendTurn('web:'+session,requestId,'',photo===null?'remove-photo':'photo',
        {photo:photo===null?null:Buffer.from(photo,'base64'),begin,language}));
    }
    if (method === 'POST' && pathname === '/api/chat') {
      const { session, requestId, message = '', action = '', voicePin, language } = await getBody(request);
      const hasPin = voicePin !== undefined;
      if ((language!==undefined&&!validLanguage(language)) || typeof session !== 'string' || !uuid.test(session) || typeof requestId !== 'string' || !uuid.test(requestId) ||
        typeof message !== 'string' || message.length > 1500 || (!hasPin && !message.trim() && !action) ||
        (hasPin && (typeof voicePin !== 'string' || !voiceDigits.test(voicePin) || message || action)) ||
        !['', 'report', 'track', 'help', 'submit', 'cancel'].includes(action)) {
        throw fail(400, 'Invalid message or conversation.');
      }
      return json(200, await sendTurn('web:' + session, requestId, message, action, { voicePin,language }));
    }
    if (method === 'POST' && pathname === '/api/telegram') return await telegramReply(request);
    if (method === 'POST' && pathname === '/api/telegram/receipt-link') {
      if (!telegramReceipts) throw fail(404, 'Telegram receipts are unavailable.');
      const site = request.headers.get('sec-fetch-site');
      if (site && site !== 'same-origin') throw fail(403, 'Open Pramaan to get your receipt.');
      const { session, reference, mode='primary' } = await getBody(request);
      if (typeof session !== 'string' || !uuid.test(session) || typeof reference !== 'string' || !/^(?:PRM-[A-F0-9]{16}|\d{8})$/.test(reference)) {
        throw fail(400, 'Invalid complaint receipt request.');
      }
      const payload = await issueTelegramReceipt('web:' + session, reference, mode);
      if (!payload) throw fail(403, 'Check your tracking number and PIN again to get a Telegram receipt.');
      if (mode==='status' || payload.removed) return json(200,payload);
      return json(200, { url: `${telegramLink}?start=${payload}` });
    }
    if (method === 'POST' && pathname.startsWith('/api/agent/')) {
      const token = env.PRAMAAN_AGENT_TOKEN;
      if (!token || !matchesSecret(request.headers.get('authorization'), 'Bearer ' + token)) throw fail(401, 'Unauthorized.');
      const input = await getBody(request);
      if (pathname === '/api/agent/register') {
        if (!validText(input.description, 1500) || !validText(input.location, 200)) throw fail(400, 'Provide a description and locality.');
        return json(201, await registerComplaint(input.description.trim(), input.location.trim()));
      }
      if (pathname === '/api/agent/status') {
        if (!validText(input.reference, 30)) throw fail(400, 'Provide a complaint reference.');
        const ticket = await complaintUpdate(input.reference.trim().toUpperCase());
        if (!ticket) throw fail(404, 'Complaint reference was not found.');
        return json(200, ticket);
      }
    }
    throw fail(404, 'Endpoint not found.');
  } catch (error) {
    const status = error.status || 500;
    if (status === 500) console.error('Request failed:', error.name);
    return json(status, status === 500 ? 'Pramaan is temporarily unavailable.' : error.message);
  }
}
