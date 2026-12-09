import { store } from './store.mjs';
import {mobileNumber,openMobile,sealMobile} from './callback-contact.mjs';
import {outboundSettings,requestHindiCall} from './phone-followups.mjs';
import {deliverPhoneReceipts,subscribePhone,unsubscribePhone} from './phone-receipts.mjs';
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
const shareContact='अपना नंबर साझा करें / Share my number';
const callButton=reference=>'हिंदी कॉल लें · '+reference;

function linkedVoiceReceipt(data,reference) {
  const canCall=data.follow && !data.sensitive && data.status!=='Resolved' && outboundSettings();
  return {text:'शिकायत दर्ज है। शिकायत नंबर '+reference+'\nस्थिति / Status: '+data.status+
    '\nअपडेट के लिए नीचे ट्रैकिंग लिंक खोलें।'+(canCall?'\nएक बार कॉल पाने के लिए “हिंदी कॉल लें” बटन दबाएँ।':''),
    webTracking:true,...(canCall && {choices:[callButton(reference)]})};
}

function telegramMessage(chatId, { text, choices, webTracking, contactChoice }) {
  return {
    chat_id: chatId,
    text: webTracking && trackingUrl ? `${text}\n\n${trackingUrl}` : text,
    protect_content: true,
    ...(choices || contactChoice ? {
      reply_markup: { keyboard: [...(contactChoice?[[{text:contactChoice,request_contact:true}]]:[]),...(choices || []).map(text => [{ text }])], resize_keyboard: true, one_time_keyboard: !contactChoice, ...(contactChoice && {is_persistent:true}) },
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
      const claim=draft?.data.phoneReceiptOffer;
      if (claim && claim.expires>Date.now()) {
        if (!claim.reference && claim.remember) {
          const ok=await subscribePhone(tx,contact.phone_number,session);
          const result={text:ok?'नंबर जुड़ गया। अब इस नंबर से दर्ज होने वाली शिकायतों की रसीद इसी चैट में मिलेगी। बंद करने के लिए /unlinkphone भेजें।':'यह नंबर जोड़ा नहीं जा सका। पहले पुराने खाते में /unlinkphone भेजें।'};
          delete draft.data.phoneReceiptOffer;
          await tx.query('UPDATE pramaan_sessions SET data=$2 WHERE id=$1',[session,JSON.stringify(draft.data)]);
          await tx.query('INSERT INTO pramaan_replies VALUES ($1,$2,$3,$4)',[session,id,JSON.stringify(result),Date.now()]);
          return result;
        }
        const {rows:[row]}=await tx.query(`SELECT c.data FROM pramaan_complaints c JOIN pramaan_voice_receipts v ON v.complaint_id=c.id
          WHERE v.reference=$1 AND c.data->'callback'->>'source'='inbound'
          AND (c.data->>'contact' IS NULL OR c.data->>'contact'=$2) FOR UPDATE OF c`,[claim.reference,session]);
        const data=row?.data;
        const matched=data && openMobile(data.callback.encrypted,data.id)===mobileNumber(contact.phone_number);
        const reply=matched?linkedVoiceReceipt(data,claim.reference)
          :{text:'यह नंबर और शिकायत इस चैट से नहीं जोड़े जा सके। वेबसाइट पर शिकायत नंबर और पिन से रसीद लें। Use your reference and PIN on the website.',webTracking:true};
        if (matched) await tx.query("UPDATE pramaan_complaints SET data=data || jsonb_build_object('contact',$2::text) WHERE id=$1",[data.id,session]);
        if (matched && claim.remember) {
          const linked=await subscribePhone(tx,contact.phone_number,session);
          reply.text+=linked?'\nइस नंबर से अगली फ़ोन शिकायतों की रसीद भी यहीं मिलेगी। बंद करें: /unlinkphone':'\nइस शिकायत की रसीद मिल गई है। भविष्य की रसीदें जोड़ने के लिए पुराना लिंक पहले हटाएँ।';
        }
        delete draft.data.phoneReceiptOffer;
        await tx.query('UPDATE pramaan_sessions SET data=$2 WHERE id=$1',[session,JSON.stringify(draft.data)]);
        await tx.query('INSERT INTO pramaan_replies VALUES ($1,$2,$3,$4)',[session,id,JSON.stringify(reply),Date.now()]);
        return reply;
      }
      const offer=draft?.data.callbackOffer;
      if(!offer||offer.expires<=Date.now())return {text:'No active callback request. नंबर सहेजा नहीं गया।'};
      const {rows:[row]}=await tx.query("SELECT data FROM pramaan_complaints WHERE id=$1 AND data->>'contact'=$2 FOR UPDATE",[offer.id,session]);
      if(!row)return {text:'No linked complaint. नंबर सहेजा नहीं गया।'};
      row.data.callback={encrypted:sealMobile(contact.phone_number,offer.id),source:'telegram',consentedAt:new Date().toISOString()};
      await tx.query('UPDATE pramaan_complaints SET data=$2 WHERE id=$1',[offer.id,JSON.stringify(row.data)]);
      delete draft.data.callbackOffer;
      await tx.query('UPDATE pramaan_sessions SET data=$2 WHERE id=$1',[session,JSON.stringify(draft.data)]);
      const result={text:(draft.data.language==='ur'?'نمبر محفوظ ہو گیا۔':draft.data.language==='hi'?'कॉल के लिए नंबर सहेजा गया।':'Callback number saved.')+' '+offer.id};
      if (!row.data.sensitive) {
        result.text+='\nOptional automated follow-up calls / शिकायत पर स्वचालित कॉल की अनुमति दें:';
        result.choices=['/callupdates '+offer.id];
      }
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
  if (mobileNumber(text)) {
    const {rows:[row]}=await store.query('SELECT data FROM pramaan_sessions WHERE id=$1',[session]);
    const offer=row?.data.phoneReceiptOffer || row?.data.callbackOffer;
    if (offer?.expires>Date.now())
      return telegramMessage(chat.id,{contactChoice:shareContact,text:'नीचे “अपना नंबर साझा करें” बटन दबाएँ और Telegram में पुष्टि करें। बटन न दिखे तो संदेश बॉक्स के पास कीबोर्ड आइकन दबाएँ।\nTap Share my number on the bot keyboard, then confirm in Telegram. A typed number cannot verify your account.'});
    return telegramMessage(chat.id,{text:'फ़ोन की रसीद के लिए /receipt और अपना आठ अंकों का शिकायत नंबर भेजें। फिर नीचे Share my number दबाएँ। To link once for future receipts, send /connectphone.'});
  }
  if (/^\/unlinkphone(?:@\w+)?$/i.test(text.trim()) && from?.id===chat.id) {
    const result=await store.transaction(async tx=>{
      await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',['pramaan:session:'+session]);
      const cached=await savedTurn(session,id,tx);
      if (cached) return cached;
      await unsubscribePhone(tx,session);
      await tx.query("UPDATE pramaan_sessions SET data=data-'phoneReceiptOffer' WHERE id=$1",[session]);
      const reply={text:'इस चैट में भविष्य की फ़ोन रसीदें बंद हैं। Automatic phone receipts disconnected.'};
      await tx.query('INSERT INTO pramaan_replies VALUES ($1,$2,$3,$4)',[session,id,JSON.stringify(reply),Date.now()]);
      return reply;
    });
    return telegramMessage(chat.id,result);
  }
  const claimCommand=/^\/(?:start(?:@\w+)?\s+case_|receipt\s+)(\d{8})$/i.exec(text.trim());
  const connect=/^\/(?:connectphone(?:@\w+)?|start(?:@\w+)?\s+connectphone)$/i.test(text.trim());
  if ((claimCommand || connect) && from?.id===chat.id) {
    const reply=await store.transaction(async tx=>{
      await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',['pramaan:session:'+session]);
      const cached=await savedTurn(session,id,tx);
      if(cached)return cached;
      if (claimCommand) {
        const {rows:[linked]}=await tx.query(`SELECT c.data FROM pramaan_voice_receipts v JOIN pramaan_complaints c ON c.id=v.complaint_id
          WHERE v.reference=$1 AND c.data->>'contact'=$2`,[claimCommand[1],session]);
        if (linked) {
          const receipt=linkedVoiceReceipt(linked.data,claimCommand[1]);
          await tx.query('INSERT INTO pramaan_replies VALUES ($1,$2,$3,$4)',[session,id,JSON.stringify(receipt),Date.now()]);
          return receipt;
        }
      }
      const now=Date.now(),offer={phoneReceiptOffer:{reference:claimCommand?.[1],remember:true,expires:now+600000}};
      await tx.query(`INSERT INTO pramaan_sessions (id,data,touched) VALUES ($1,$2,$3)
        ON CONFLICT (id) DO UPDATE SET data=(pramaan_sessions.data-'callbackOffer') || EXCLUDED.data,touched=EXCLUDED.touched`,[session,JSON.stringify(offer),now]);
      const result={contactChoice:shareContact,text:'नीचे “अपना नंबर साझा करें” बटन दबाएँ और Telegram में पुष्टि करें। बटन न दिखे तो संदेश बॉक्स के पास कीबोर्ड आइकन दबाएँ। एक बार जोड़ने पर इस नंबर से दर्ज होने वाली फ़ोन शिकायतों की रसीदें यहीं आएँगी। /unlinkphone से बंद करें।\nTap Share my number once to receive receipts for future calls here. To claim only one receipt, use the PIN-verified link on the website.',webTracking:true};
      await tx.query('INSERT INTO pramaan_replies VALUES ($1,$2,$3,$4)',[session,id,JSON.stringify(result),now]);
      return result;
    });
    return telegramMessage(chat.id,reply);
  }
  const single=/^(?:\/hindicall(?:@\w+)?(?:\s+(\d{8}))?|हिंदी कॉल लें · (\d{8}))$/iu.exec(text.trim());
  if (single && from?.id===chat.id) {
    let reference=single[1] || single[2];
    if (!reference) {
      const {rows}=await store.query(`SELECT v.reference FROM pramaan_voice_receipts v JOIN pramaan_complaints c ON c.id=v.complaint_id
        WHERE c.data->>'contact'=$1 AND c.data ? 'follow' AND c.data->'callback'->>'source'='inbound'
          AND c.data->>'sensitive' IS DISTINCT FROM 'true' AND c.data->>'status'!='Resolved'
        ORDER BY v.reference LIMIT 8`,[session]);
      if (!rows.length) return telegramMessage(chat.id,{text:'कॉल के लिए पहले इस चैट में अपनी रसीद जोड़ें। /receipt के बाद आठ अंकों का शिकायत नंबर लिखकर भेजें।'});
      if (rows.length>1) return telegramMessage(chat.id,{text:'किस शिकायत के लिए हिंदी कॉल चाहिए? नीचे नंबर चुनें या /hindicall के बाद शिकायत नंबर लिखें।',choices:rows.map(r=>callButton(r.reference))});
      reference=rows[0].reference;
    }
    const sent=await requestHindiCall(session,reference,id);
    if (!sent) {
      const {rows}=await store.query(`SELECT 1 FROM pramaan_voice_receipts v JOIN pramaan_complaints c ON c.id=v.complaint_id
        WHERE v.reference=$1 AND c.data->>'contact'=$2`,[reference,session]);
      if (!rows.length) return telegramMessage(chat.id,{text:'पहले इस चैट में अपनी फ़ोन रसीद जोड़ें। नीचे दिए बटन को दबाएँ, फिर Telegram में अपना नंबर साझा करें।',choices:['/receipt '+reference]});
    }
    return telegramMessage(chat.id,{text:sent?'आपके साझा किए नंबर पर एक हिंदी कॉल का अनुरोध भेजा गया है।':'अभी नई कॉल उपलब्ध नहीं है। अगर आपने अभी अनुरोध किया है, तो दूसरी कॉल नहीं जाएगी।'});
  }
  const callCommand=/^\/(callupdates|stopcalls)\s+(PRM-[a-f\d]{16}|\d{8})$/i.exec(text.trim());
  if (callCommand && from?.id===chat.id) {
    const reply=await store.transaction(async tx=>{
      await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))',['pramaan:session:'+session]);
      const cached=await savedTurn(session,id,tx);
      if (cached) return cached;
      const {rows:[row]}=await tx.query(`SELECT data FROM pramaan_complaints WHERE data->>'contact'=$1
        AND (id=$2 OR data->>'voiceRef'=$2) FOR UPDATE`,[session,callCommand[2].toUpperCase()]);
      const enabled=callCommand[1].toLowerCase()==='callupdates';
      const data=row?.data;
      if (!data?.callback || !['inbound','telegram'].includes(data.callback.source) || (enabled && (data.sensitive || data.status==='Resolved')))
        return {text:'No eligible linked number for this complaint. इस शिकायत पर कॉल उपलब्ध नहीं है।'};
      if (data.callback.automated!==enabled) {
        data.callback.automated=enabled;
        data.callback.consentedAt=new Date().toISOString();
        await tx.query('UPDATE pramaan_complaints SET data=$2 WHERE id=$1',[data.id,JSON.stringify(data)]);
      }
      const result=enabled?{text:'You opted into automated calls for this complaint. स्वचालित फ़ॉलो-अप कॉल की अनुमति दर्ज हुई।',choices:['/stopcalls '+data.id]}
        :{text:'Automated calls stopped for this complaint. इस शिकायत की स्वचालित कॉल बंद हैं।'};
      await tx.query('INSERT INTO pramaan_replies VALUES ($1,$2,$3,$4)',[session,id,JSON.stringify(result),Date.now()]);
      return result;
    });
    return telegramMessage(chat.id,reply);
  }
  const replyTo=update.message.reply_to_message;
  const feedback = await telegramFeedback(session,text,replyTo?.from?.is_bot ? replyTo.text || '' : '');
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
      '\n\nकॉल की रसीद के लिए /receipt और अपना आठ अंकों का शिकायत नंबर भेजें। फिर उसी मोबाइल नंबर को साझा करें जिससे कॉल की थी। पिन यहाँ न भेजें।\nFor a phone receipt, send /receipt followed by your eight-digit reference, then share your calling number. You can also verify your PIN on the website and choose Get Telegram receipt. Use Copy link command if the link only opens this greeting.'});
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

async function sendPrivate(session,prompt) {
    if (!telegramLink || !/^telegram:[1-9]\d*$/.test(session)) throw new Error('No private destination.');
    await telegramApi('sendMessage',telegramMessage(Number(session.slice(9)),prompt),AbortSignal.timeout(5000));
}
export async function deliverReceipts(reference=null) {
  if (telegramLink) await deliverPhoneReceipts(sendPrivate,reference);
}
export async function deliverFollowups(only=null) {
  if (!only) await deliverReceipts().catch(()=>console.warn('Telegram receipt sweep deferred.'));
  return runFollowups(sendPrivate,Date.now(),100,only);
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
