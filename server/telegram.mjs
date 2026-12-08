import { store } from './store.mjs';
import {mobileNumber,sealMobile} from './callback-contact.mjs';
import { setTimeout as delay } from 'node:timers/promises';
import { requestPriority, savedTurn, sendTurn } from './complaints.mjs';
import { telegramFeedback, runFollowups } from './followups.mjs';
import { speechToTextConfigured, transcribeSpeech } from './sarvam-stt.mjs';
import { photoLimit } from './photos.mjs';
import { redeemTelegramReceipt, telegramReceiptCommand } from './telegram-receipts.mjs';

const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
const username = (process.env.TELEGRAM_BOT_USERNAME?.trim() || 'PramaanBBot').replace(/^@/, '');
export const telegramMode = process.env.TELEGRAM_MODE || (process.env.TELEGRAM_WEBHOOK_SECRET ? 'webhook' : 'polling');
const configured = /^\d+:[a-z\d_-]{20,}$/i.test(token || '') && /^[a-z_\d]{5,32}$/i.test(username || '');
export const telegramLink = configured && (telegramMode === 'polling' ||
  (telegramMode === 'webhook' && process.env.TELEGRAM_WEBHOOK_SECRET)) ? 'https://t.me/' + username : null;
const productionDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
const trackingUrl = productionDomain && /^[a-z\d.-]+\.[a-z]{2,}$/i.test(productionDomain)
  ? `https://${productionDomain}/#track-complaint` : null;
export const telegramReceipts = Boolean(telegramLink && trackingUrl);

const maxAudioBytes = 4 * 1024 * 1024;
const formats = /\.(ogg|oga|opus|wav|mp3|m4a|aac|flac|webm)$/i;
const voiceLimit = 'Please send an audio note of up to 30 seconds and 4 MB, or type your reply. 30 सेकंड और 4 MB तक का ऑडियो भेजें या लिखकर जवाब दें।';
const voiceUnavailable = 'Voice transcription is unavailable right now. Please type your reply. अभी ऑडियो को टेक्स्ट में बदलना उपलब्ध नहीं है। कृपया लिखकर जवाब दें।';
const voiceUnclear = 'I couldn’t hear clear speech. Try a shorter recording or type your reply. आवाज़ साफ़ नहीं थी। छोटा ऑडियो भेजें या लिखकर जवाब दें।';

function telegramMessage(chatId, { text, choices, webTracking, contactChoice }) {
  return {
    chat_id: chatId,
    text: webTracking && trackingUrl ? `${text}\n\n${trackingUrl}` : text,
    protect_content: true,
    ...(choices ? {
      reply_markup: { keyboard: [...(contactChoice?[[{text:contactChoice,request_contact:true}]]:[]),...choices.map(text => [{ text }])], resize_keyboard: true, one_time_keyboard: true },
    } : {}),
  };
}

async function downloadMedia(fileId, signal, image=false) {
  const limit=image?photoLimit:maxAudioBytes;
  const { file_path: path, file_size: size } = await telegramApi('getFile', { file_id: fileId }, signal);
  if (size > limit) return null;
  if (typeof path !== 'string' || !/^[\w./-]+$/.test(path) ||
      path.split('/').some(part => !part || part === '.' || part === '..')) throw new Error('Invalid media path.');
  const extension = path.match(image?/\.(jpeg|jpg|png|webp)$/i:formats)?.[1]?.toLowerCase();
  if (!extension) throw Object.assign(new Error('Unsupported media format.'), { status: 415 });

  const response = await fetch(`https://api.telegram.org/file/bot${token}/${path}`, { redirect: 'error', signal });
  if (!response.ok || !response.body) throw new Error('Media download failed.');
  if (Number(response.headers.get('content-length')) > limit) {
    await response.body.cancel();
    return null;
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > limit) return null;
    chunks.push(chunk);
  }
  return { bytes: Buffer.concat(chunks, bytes), filename: 'telegram.' + (extension === 'oga' ? 'ogg' : extension) };
}

const pendingVoiceUpdates = new Map();
async function voiceTurn(media, session, id) {
  const existing = await savedTurn(session, id);
  if (existing) return existing;
  if (media.duration > 30 || media.file_size > maxAudioBytes) return { text: voiceLimit };
  if (!speechToTextConfigured) return { text: voiceUnavailable };

  let transcript;
  try {
    const signal = AbortSignal.timeout(25_000);
    const file = await downloadMedia(media.file_id, signal);
    if (!file) return { text: voiceLimit };
    const {rows:[draft]} = await store.query('SELECT data FROM pramaan_sessions WHERE id=$1',[session]);
    transcript = await transcribeSpeech(file.bytes, file.filename, signal, draft?.data.speechLanguage);
  } catch (error) {
    if ([400, 413, 415, 422].includes(error.status)) return { text: voiceUnclear };
    if (error.status) console.warn(`Telegram speech transcription failed (HTTP ${error.status}).`);
    return { text: voiceUnavailable };
  }
  if (!transcript.text || !/\p{L}/u.test(transcript.text)) return { text: voiceUnclear };
  if (transcript.text.length > 1500) return { text: voiceLimit };
  return sendTurn(session, id, transcript.text, undefined, { voice: true, detectedLanguage: transcript.language });
}

export async function telegramResponse(update) {
  const { chat, from, text, voice, audio, document } = update.message || {};
  if (chat?.type !== 'private' || !Number.isSafeInteger(chat.id) || !Number.isSafeInteger(update.update_id)) return null;
  const session = 'telegram:' + chat.id;
  const id = String(update.update_id);
  const contact=update.message.contact;
  if(contact){
    if(from?.id!==chat.id||contact.user_id!==from.id||!mobileNumber(contact.phone_number))
      return telegramMessage(chat.id,{text:'Use Share my number to share your own Indian mobile number. केवल अपना मोबाइल नंबर साझा करें।'});
    const reply=await store.transaction(async tx=>{
      await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',['pramaan:session:'+session]);
      const cached=await savedTurn(session,id,tx);
      if(cached)return cached;
      const {rows:[draft]}=await tx.query('SELECT data FROM pramaan_sessions WHERE id=$1',[session]);
      const offer=draft?.data.callbackOffer;
      if(!offer||offer.expires<=Date.now())return {text:'No active callback request. नंबर सहेजा नहीं गया।'};
      const {rows:[row]}=await tx.query("SELECT data FROM pramaan_complaints WHERE id=$1 AND data->>'contact'=$2 FOR UPDATE",[offer.id,session]);
      if(!row)return {text:'No linked complaint. नंबर सहेजा नहीं गया।'};
      row.data.callback={encrypted:sealMobile(contact.phone_number,offer.id),source:'telegram',consentedAt:new Date().toISOString()};
      await tx.query('UPDATE pramaan_complaints SET data=$2 WHERE id=$1',[offer.id,JSON.stringify(row.data)]);
      delete draft.data.callbackOffer;
      await tx.query('UPDATE pramaan_sessions SET data=$2 WHERE id=$1',[session,JSON.stringify(draft.data)]);
      const result={text:(draft.data.language==='ur'?'نمبر محفوظ ہو گیا۔':draft.data.language==='hi'?'कॉल के लिए नंबर सहेजा गया।':'Callback number saved.')+' '+offer.id};
      await tx.query('INSERT INTO pramaan_replies VALUES ($1,$2,$3,$4)',[session,id,JSON.stringify(result),Date.now()]);
      return result;
    });
    return telegramMessage(chat.id,reply);
  }
  const image=update.message.photo?.at(-1) || (/^image\/(jpeg|png|webp)$/.test(document?.mime_type)?document:null);
  const remove=text?.trim().toLowerCase()==='/removephoto';
  if (image || remove) {
    const existing=await savedTurn(session,id);
    if (existing) return telegramMessage(chat.id,existing);
    if (update.message.caption) return telegramMessage(chat.id,{text:'Please send the description as text first, then the photo without a caption at review.\nपहले विवरण लिखें। समीक्षा के समय बिना कैप्शन के फ़ोटो भेजें।'});
    try {
      const file=image && !(image.file_size>photoLimit) ? await downloadMedia(image.file_id,AbortSignal.timeout(6500),true) : null;
      if (image && !file) return telegramMessage(chat.id,{text:'Send one photo up to 2 MB. 2 MB तक की एक फ़ोटो भेजें।'});
      return telegramMessage(chat.id,await sendTurn(session,id,'',remove?'remove-photo':'photo',{photo:file?.bytes}));
    } catch (error) {
      const message=error.status===409?'Send a photo when reviewing the complaint.\nशिकायत की समीक्षा के समय फ़ोटो भेजें।'
        :(error.status===422?error.message:'Could not attach this photo. Try again or continue without one.')+
        '\nफ़ोटो नहीं जुड़ी। निजी जानकारी हटाकर साफ़ फ़ोटो भेजें या बिना फ़ोटो के आगे बढ़ें।';
      return telegramMessage(chat.id,{text:message});
    }
  }
  const media = voice || audio ||
    (formats.test(document?.file_name || '') && /^(?:audio\/|application\/(?:ogg|octet-stream)$)/i
      .test(document.mime_type || 'application/octet-stream') ? document : null);
  if (media?.file_id) {
    const key = session + ':' + id;
    let pending = pendingVoiceUpdates.get(key);
    if (!pending) {
      pending = voiceTurn(media, session, id).finally(() => pendingVoiceUpdates.delete(key));
      pendingVoiceUpdates.set(key, pending);
    }
    return telegramMessage(chat.id, await pending);
  }
  if (typeof text !== 'string' || !text.trim()) return null;
  const feedback = await telegramFeedback(session,text);
  if (feedback) return telegramMessage(chat.id,feedback);
  if (/^\/priority\b/i.test(text.trim())) {
    const match=/^\/priority\s+(PRM-[a-f\d]{16}|\d{8})\s+([\s\S]+)/i.exec(text.trim());
    if (!match) return telegramMessage(chat.id,{text:'Use /priority <reference> <what changed>\n/priority <शिकायत नंबर> <नई परेशानी>'});
    const reply=await requestPriority(match[1].toUpperCase(),match[2],[session]);
    return telegramMessage(chat.id,{text:/[\u0900-\u097F]/.test(match[2])?reply.hi:reply.text});
  }
  if (text.length > 1500) return telegramMessage(chat.id, { text: 'Please shorten your message to 1,500 characters.' });
  const receipt = text.trim().match(telegramReceiptCommand);
  if (receipt && telegramReceipts) {
    const hindi = /^hi(?:-|$)/i.test(from?.language_code || '');
    return telegramMessage(chat.id, await redeemTelegramReceipt(session, id, receipt[1], hindi));
  }
  if (/^\/(?:link(?:@\w+)?(?:\s|$)|start(?:@\w+)?\s+receipt)/i.test(text.trim())) {
    return telegramMessage(chat.id,{webTracking:true,text:'यह लिंक मान्य नहीं है। वेबसाइट से नया कमांड कॉपी करें। पिन यहाँ न भेजें।\nCopy a fresh link command from your verified receipt. Never send your PIN in Telegram.'});
  }
  const reply = await sendTurn(session, id, text);
  if (telegramReceipts && /^\/start(?:@\w+)?$/i.test(text.trim())) {
    return telegramMessage(chat.id,{...reply,webTracking:true,text:reply.text+
      '\n\nकॉल की रसीद के लिए नीचे वेबसाइट खोलें। पिन सिर्फ़ वेबसाइट पर डालें।\nFor a phone complaint, verify your PIN on the website below. Choose Get Telegram receipt. If you only see this greeting, use Copy link command on the receipt.'});
  }
  if (speechToTextConfigured && /^\/help(?:@\w+)?(?:\s|$)/i.test(text.trim())) {
    return telegramMessage(chat.id, {
      ...reply,
      text: `${reply.text}\n\nYou can send a Hindi or English voice note up to 30 seconds. Sarvam transcribes it. Choose हिंदी, English or اردو before recording for better recognition. Send /edit if the transcript is wrong.\nआप 30 सेकंड तक का हिंदी या अंग्रेज़ी ऑडियो भेज सकते हैं। Sarvam उसे टेक्स्ट में बदलता है।`,
    });
  }
  return telegramMessage(chat.id, reply);
}

async function telegramApi(method, payload, signal, timeout = 10_000) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]),
  });
  const body = await response.json();
  if (!response.ok || !body.ok) {
    const code = Number(body.error_code) || response.status;
    throw Object.assign(new Error(`Telegram ${method} failed (HTTP ${code}).`), {
      code, retryAfter: Math.min(60, Math.max(2, Number(body.parameters?.retry_after) || 2)),
    });
  }
  return body.result;
}

export function deliverFollowups(only=null) {
  return runFollowups(async (session,prompt)=>{
    if (!telegramLink || !/^telegram:[1-9]\d*$/.test(session)) throw new Error('No private destination.');
    await telegramApi('sendMessage',telegramMessage(Number(session.slice(9)),prompt),AbortSignal.timeout(5000));
  },Date.now(),100,only);
}

export async function runTelegram(signal) {
  if (!telegramLink || telegramMode !== 'polling') return;
  let offset;
  let verified = false;
  while (!signal.aborted) {
    try {
      if (!verified) {
        const bot = await telegramApi('getMe', {}, signal);
        if (!bot.is_bot || bot.username?.toLowerCase() !== username.toLowerCase()) {
          console.error('The Telegram token belongs to a different bot. Check TELEGRAM_BOT_USERNAME.');
          return;
        }
        const hook = await telegramApi('getWebhookInfo', {}, signal);
        if (hook.url) {
          console.error('This Telegram bot already has a webhook. Use webhook mode or remove the existing webhook before polling.');
          return;
        }
        verified = true;
        console.log(`Telegram @${bot.username} is polling for private messages.`);
      }
      const updates = await telegramApi('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] }, signal, 35_000);
      for (const update of updates) {
        const reply = await telegramResponse(update);
        if (reply) {
          try {
            await telegramApi('sendMessage', reply, signal);
          } catch (error) {
            if (![400, 403].includes(error.code)) throw error;
            console.warn('Telegram rejected a reply to a private chat.');
          }
        }
        offset = update.update_id + 1;
      }
    } catch (error) {
      if (signal.aborted) return;
      if ([401, 403, 404, 409].includes(error.code)) {
        console.error(error.message);
        return;
      }
      console.warn(error.code ? error.message : 'Telegram polling could not complete. Retrying.');
      await delay((error.retryAfter || 2) * 1000, undefined, { signal }).catch(() => {});
    }
  }
}
