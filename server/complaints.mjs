import {webCopy} from './web-copy.mjs';
import {localQuestion,uiLanguage} from '../shared/chat-languages.mjs';
import { advance, editDraft, interview, languageOf, optional, question, skipLabel, summary, filingDetails } from './interview.mjs';
import { refusesFiling, unsafeInstruction } from './intake.mjs';
import { createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { localClassification, signals, triage } from './triage.mjs';
import { resolvePlace } from './kanpur.mjs';
import { store } from './store.mjs';
import { allocate, priorityOf, ranks } from './assignment.mjs';
import { estimate, schedule, webOwner, save } from './followups.mjs';
import { containsPrivateDetails, nextTelegramTurn, photoReview } from './telegram-flow.mjs';
import { scanPhoto } from './photos.mjs';
import {callerNumber,sealMobile} from './callback-contact.mjs';
import {enqueuePhoneReceipt} from './phone-receipts.mjs';

export const sampleReference = 'PRM-DEMO';
const sample = {
  id: sampleReference, category: 'Sanitation', location: 'Govind Nagar',
  desk: 'Municipal sanitation', status: 'In progress', sample: true,
};
const referencePattern = /\bPRM-(?:[A-Z0-9]{16}|DEMO)\b/i;
const english = {
  sample:'Here’s a sample complaint update.',update:'Here’s the latest recorded status for your complaint.',missing:'I couldn’t find that complaint. Check the reference and try again.',
  safety:'When you’re safe, tell me the locality if you still want to file a complaint.',
  cancel:'Draft cleared. You can report an issue or track a complaint whenever you’re ready.',early:'There is no report ready to submit. Start by describing the issue.',
  wrong:'The reference and PIN could not be verified. Check both numbers, or wait a minute before trying again.',pin:'Enter the eight-digit tracking PIN you received on the call.',
  confirm:'Type “submit” to save this report or “cancel” to discard it.',short:'Please shorten your answer. ',
  saved:'Your complaint was saved in Pramaan. Keep this reference and return on this device for follow-ups.',
  report: 'What happened? Describe the civic issue you want to report. You can attach a photo now or during review.',
  track: 'Enter your complaint reference, or try PRM-DEMO for a sample update.',
  help: 'You can report drinking water, sanitation, electricity, roads, ration, and Anganwadi issues in Kanpur Nagar. I can also look up a Pramaan complaint by its reference.',
  emergency: 'Keep away from the danger and call 112 if it’s safe to do so. Pramaan cannot dispatch emergency responders.',
  privacy: 'Please remove private details such as a phone number, Aadhaar, OTP, password, or bank details before resending.',
};

async function prepareComplaint(description, locationText, { when, language, placeId, details, emergency, sensitive } = {}) {
  const result = await triage({ description, locationText, language, placeId, emergency, sensitive, context:[locationText,when,...Object.values(details||{})].filter(Boolean).join('\n'), roadOwner: details?.roadOwner });
  const record = {
    id: 'PRM-' + randomBytes(8).toString('hex').toUpperCase(),
    category: result.categoryLabel,
    location: result.place?.label || 'Pending location review',
    desk: result.deskLabel,
    priority: result.priority,
    sensitive: result.sensitive,
    status: ({ assigned: 'Queued for review', needs_review: 'Needs review', priority_review: 'Priority review' })[result.status],
    createdAt: new Date().toISOString(),
    description,
    locationText,
    ...(when ? { when } : {}),
    ...(details && Object.keys(details).length ? { details } : {}),
  };
  if (language) record.language = language;
  record.hindi = uiLanguage(language)==='hi';
  record.dueAt = estimate(record);
  schedule(record,Date.parse(record.dueAt));
  return record;
}

function publicRecord(record) {
  const { id, category, location, desk, status, createdAt, updatedAt } = record;
  return { id, category, location, desk, status, createdAt, dueAt:estimate(record), urgency:priorityOf(record),
    ...(record.review && {review:record.review}), ...(updatedAt && { updatedAt }) };
}

export async function requestPriority(reference,reason,sessions) {
  const danger=signals(reason).priority==='emergency';
  const answer=(text,hi)=>({text:(danger?english.emergency+' ':'')+text,hi:(danger?'सुरक्षित जगह से 112 पर कॉल करें। ':'')+hi});
  if (reason.trim().length<10 || reason.length>600 || containsPrivateDetails(reason))
    return answer('Describe the new impact in 10–600 characters without private details.','निजी जानकारी के बिना 10 से 600 अक्षरों में नई परेशानी बताएं।');
  return store.transaction(async tx=>{
    const {rows:[row]}=await tx.query(`SELECT c.data FROM pramaan_complaints c LEFT JOIN pramaan_voice_receipts v ON v.complaint_id=c.id
      WHERE (c.id=$1 OR v.reference=$1) AND (c.data->>'owner'=ANY($2::text[]) OR c.data->>'contact'=ANY($3::text[]))
      FOR UPDATE OF c`,[reference,sessions.filter(s=>s.startsWith('web:')).map(webOwner),sessions.filter(s=>s.startsWith('telegram:'))]);
    const data=row?.data;
    if (!data) return answer('Use the original filing device or linked chat. For a call, verify your PIN first.','मूल डिवाइस या जुड़े चैट से अनुरोध करें। कॉल के लिए पहले पिन सत्यापित करें।');
    if (['Resolved','Awaiting confirmation'].includes(data.status)) return answer('This case is closed or awaiting your confirmation.','यह मामला बंद है या आपकी पुष्टि बाकी है।');
    const current=priorityOf(data);
    if (current==='emergency') return answer('This case already has the highest priority.','यह शिकायत पहले ही सर्वोच्च प्राथमिकता पर है।');
    const {rows:[last]}=await tx.query("SELECT state,decided FROM pramaan_requests WHERE complaint=$1 AND kind='priority' ORDER BY created DESC LIMIT 1",[data.id]);
    if (last?.state==='pending') return answer('A priority review is already pending.','प्राथमिकता की समीक्षा पहले से लंबित है।');
    if (!danger && last && Date.now()-Date.parse(last.decided)<86400000)
      return answer('The district head reviewed this recently. Allow 24 hours before another request.','हाल में समीक्षा हुई है। अगले अनुरोध से पहले 24 घंटे प्रतीक्षा करें।');
    const proposed=danger?'emergency':ranks[Math.max(0,Math.min(ranks.indexOf(current)-1,ranks.indexOf(signals(reason).priority)))];
    await tx.query(`INSERT INTO pramaan_requests(id,complaint,kind,source,author,reason,proposed)
      VALUES($1,$2,'priority',$3,'Resident',$4,$5)`,[randomUUID(),data.id,data.desk,reason.trim(),proposed]);
    data.review='pending';
    await save(tx,data);
    return answer('Sent to the district head for priority review.','प्राथमिकता समीक्षा के लिए जिला प्रमुख को अनुरोध भेज दिया गया है।');
  });
}

export async function registerComplaint(description, locationText) {
  const record = await prepareComplaint(description, locationText);
  await store.transaction(tx=>insertComplaint(tx,record));
  return publicRecord(record);
}

// Sarvam may translate the tool arguments when a caller interrupts the reply.
// Compare the complete site, including landmarks and numbers. Unknown words
// must match literally. These aliases never influence jurisdiction or routing.
const siteWords = new Map(Object.entries({
  'कानपुर':'kanpur', 'दबौली':'daboli', 'दबोली':'daboli', dabauli:'daboli', dabouli:'daboli',
  'दुर्गा':'durga', 'मंदिर':'temple', mandir:'temple', 'सामने':'opposite', 'पास':'near',
  'गली':'lane', 'रोड':'road', 'सड़क':'road', 'स्कूल':'school', 'बाजार':'market',
  'नगर':'nagar', 'पार्क':'park', 'चौराहा':'crossing', 'अस्पताल':'hospital',
  'के':'', 'की':'', 'वाली':'', 'the':'',
}));
function voiceSite(text) {
  const place = resolvePlace(null, text);
  if (place?.kind === 'city') return place.id;
  return (text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [])
    .map(word => siteWords.get(word) ?? word).filter(Boolean).sort().join(' ');
}

// A shared service and address alone cannot distinguish two problems.
// Only accept translations of recognizable incidents, never a fuzzy match.
function incident(text) {
  const patterns = [
    /(?:dirty|contaminated) water|गंदा पानी|दूषित पानी/iu,
    /\b(?:no water|without water|water supply (?:has stopped|is off))\b|पानी.{0,20}नहीं (?:आ|मिल)|पानी.{0,18}बंद/iu,
    /power (?:cut|outage)|no electricity|बिजली.{0,16}(?:नहीं आ|गई|बंद)/iu,
    /garbage.{0,24}(?:not collected|not been collected)|कूड़ा.{0,18}नहीं उठ/iu,
    /\bpotholes?\b|गड्ढ/iu,
    /(?:blocked|clogged) drain|नाल[ीा].{0,10}(?:जाम|बंद)/iu,
  ];
  const matches = patterns.filter(pattern => pattern.test(text));
  return matches.length === 1 ? matches[0].source : null;
}

function immediateVoiceRetry(record, description, location, input) {
  const age = Date.now() - Date.parse(record.createdAt);
  if (age < 0 || age > 15_000 || record.sensitive || record.priority === 'emergency') return false;
  const details = input.details || {};
  const risk = signals([description, location, ...Object.values(details)].join('\n'));
  const category = localClassification(description);
  if (!category || category !== localClassification(record.description) || risk.sensitive ||
      risk.priority !== signals([record.description, record.locationText, ...Object.values(record.details || {})].join('\n')).priority) return false;

  // A barge-in can discard Sarvam's first response even after commit.
  // Use matching interview answers as the identity of a paraphrased report.
  if (location === record.locationText && Object.keys(details).length >= 2 &&
      isDeepStrictEqual(details, record.details) && (!input.placeId || resolvePlace(input.placeId)?.label === record.location))
    return true;

  if (input.placeId || record.language === input.language) return false;
  const issue = incident(description);
  const site = voiceSite(location);
  return issue && issue === incident(record.description) && site && site === voiceSite(record.locationText);
}

export async function registerVoiceComplaint(interactionId, description, location, input, db = store) {
  return db.transaction(async tx => {
    await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['pramaan:voice:' + interactionId]);
    const { rows: [existing] } = await tx.query(
      `SELECT v.reference,c.data FROM pramaan_voice_receipts v
       JOIN pramaan_complaints c ON c.id=v.complaint_id WHERE v.interaction_id=$1`, [interactionId]);
    if (existing) {
      // Only replay the same confirmed submission. Never give a different report an old PIN.
      const exact = existing.data.description === description && existing.data.locationText === location;
      if (!recentVoiceRecord(existing.data) || (!exact && !immediateVoiceRetry(existing.data, description, location, input)))
        throw Object.assign(new Error('This call already filed another report.'), {status:409});
      return existing.reference;
    }

    const record = await prepareComplaint(description, location, input);
    const number=callerNumber(input?.callerNumber);
    if (number) record.callback={source:'inbound',encrypted:sealMobile(number,record.id,'inbound'),
      consentedAt:record.createdAt,automated:input.automatedCallConsent===true};
    await insertComplaint(tx, record);
    for (let attempt = 0; attempt < 10; attempt++) {
      const reference = String(randomInt(100_000_000)).padStart(8, '0');
      const { rows } = await tx.query(`INSERT INTO pramaan_voice_receipts VALUES ($1, $2, $3)
        ON CONFLICT (reference) DO NOTHING RETURNING reference`, [interactionId, reference, record.id]);
      if (rows.length) {
        await tx.query("UPDATE pramaan_complaints SET data=data || jsonb_build_object('voiceRef',$2::text) WHERE id=$1",[record.id,reference]);
        if (number) await enqueuePhoneReceipt(tx,record,reference,number);
        return reference;
      }
    }
    throw new Error('Could not allocate a voice complaint reference.');
  });
}

export const voiceDigits = /^\d{8}$/;

// Calls last at most 15 minutes. Allow five more for a delayed tool retry.
function recentVoiceRecord(data) {
  const age = Date.now() - Date.parse(data.createdAt);
  return age >= -30_000 && age <= 20 * 60_000;
}

export async function voiceFilingSaved(interactionId, db = store) {
  const {rows:[row]} = await db.query(`SELECT c.data->>'createdAt' AS "createdAt"
    FROM pramaan_voice_receipts v JOIN pramaan_complaints c ON c.id=v.complaint_id
    WHERE v.interaction_id=$1`, [interactionId]);
  return Boolean(row && recentVoiceRecord(row));
}

export function voiceComplaintPin(reference) {
  const key = process.env.PRAMAAN_TRACKING_PIN_KEY;
  if (!key) throw new Error('Voice tracking is not configured.');
  const hash = createHmac('sha256', key).update(reference).digest().readBigUInt64BE();
  return String(hash % 100_000_000n).padStart(8, '0');
}

export async function voiceComplaintUpdate(reference, pin, db = store) {
  if (!voiceDigits.test(reference) || !voiceDigits.test(pin) ||
    !timingSafeEqual(Buffer.from(pin), Buffer.from(voiceComplaintPin(reference)))) return null;
  const { rows: [row] } = await db.query(
    'SELECT c.data FROM pramaan_voice_receipts v JOIN pramaan_complaints c ON c.id=v.complaint_id WHERE v.reference=$1', [reference]);
  return row ? publicRecord(row.data) : null;
}

export async function checkVoiceReceipt(reference, pin, db = store) {
  if (!process.env.PRAMAAN_TRACKING_PIN_KEY) return null;
  const now = Date.now();
  const { rows } = await db.query(`INSERT INTO pramaan_voice_lookup_limits AS limit_row
    SELECT reference, $2, 1 FROM pramaan_voice_receipts WHERE reference = $1
    ON CONFLICT (reference) DO UPDATE SET
      resets_at = CASE WHEN limit_row.resets_at <= $3 THEN $2 ELSE limit_row.resets_at END,
      attempts = CASE WHEN limit_row.resets_at <= $3 THEN 1 ELSE limit_row.attempts + 1 END
    WHERE limit_row.resets_at <= $3 OR limit_row.attempts < 5
    RETURNING reference`, [reference, now + 60_000, now]);
  if (!rows.length) return null;
  const ticket = await voiceComplaintUpdate(reference, pin, db);
  return ticket ? { ...ticket, id: reference } : null;
}

async function insertComplaint(db, record) {
  await db.query('INSERT INTO pramaan_complaints VALUES ($1, $2)', [record.id, JSON.stringify(record)]);
  await allocate(db);
}

export async function complaintUpdate(id, db = store) {
  if (id === sampleReference) return sample;
  const { rows: [row] } = await db.query('SELECT data FROM pramaan_complaints WHERE id = $1', [id]);
  const record = row?.data;
  return record ? publicRecord(record) : null;
}

function stopWebLookup({ lookup, voiceReference, ...state }) {
  if (state.step === 'reference') delete state.step;
  return state;
}

async function nextTurn(db, state, raw, action, voicePin) {
  const message = raw.trim();
  const prompts=webCopy(state.language||languageOf(message),english);
  if (voicePin) {
    if (!state.voiceReference) return { state, reply: { text: prompts.track } };
    const ticket = await checkVoiceReceipt(state.voiceReference, voicePin, db);
    return ticket
      ? {
        state: { ...stopWebLookup(state), telegramReceipt: { reference: ticket.id, expiresAt: Date.now() + 10 * 60_000 } },
        reply: { text: prompts.update, ticket, telegramReceipt: true },
      }
      : { state, reply: { text: prompts.wrong, requestPin: true } };
  }
  const danger = signals(message).priority === 'emergency';
  if (containsPrivateDetails(message)) return {
    state,
    reply: { text: danger ? `${prompts.emergency}\n\n${prompts.privacy}` : prompts.privacy },
  };
  if (!action && !state.lookup && !state.voiceReference && !referencePattern.test(message) &&
      !unsafeInstruction(message) && !refusesFiling(message) && !/^\/?(?:cancel|track|status|help|report|register)$/i.test(message)) {
    const edit=editDraft(state,message,{begin:/^(?:edit|सुधारें|ترمیم کریں|ترمیم)$/iu.test(message),danger});
    if (edit) {
      const reply=edit.reply || webPrompt(edit.state);
      if (danger) reply.text=prompts.emergency+'\n\n'+reply.text;
      return {state:edit.state,reply};
    }
  }
  if (danger && state.description) {
    const next=advance({...state,emergency:true,impact:[state.impact,message].filter(Boolean).join('\n')});
    const reply=webPrompt(next);
    return {state:next,reply:{...reply,text:prompts.emergency+'\n\n'+reply.text}};
  }
  if (danger) return { state: { ...state,step: 'location', description: message, language:state.language||languageOf(message), emergency:true }, reply: { text: `${prompts.emergency}\n\n${prompts.safety}` } };
  if (refusesFiling(message)) return {state:{},reply:{text:'Draft cancelled. मसौदा रद्द हुआ।'}};
  if (unsafeInstruction(message)) return {state,reply:{text:prompts.help}};
  const reference = message.match(referencePattern)?.[0].toUpperCase();
  if (reference) {
    const ticket = await complaintUpdate(reference, db);
    const reply = ticket
      ? { text: ticket.sample ? prompts.sample : prompts.update, ticket }
      : { text: prompts.missing };
    const draft = stopWebLookup(state);
    return { state: ticket ? draft : { ...draft, lookup: true }, reply };
  }

  const command = action || (/^\/?(?:start|help)$|^what can i report\??$/i.test(message) ? 'help'
    : /^\/?(?:report|register|file)(?: (?:a |new )?complaint)?[.!]?$/i.test(message) ? 'report'
    : /^\/?(?:track|status)(?: (?:a |my )?complaint)?[.!]?$/i.test(message) ? 'track'
    : /^\/?cancel$/i.test(message) ? 'cancel' : '');

  if (command === 'cancel') return { state: {}, reply: { text: prompts.cancel } };
  if (command === 'help') return { state, reply: { text: prompts.help } };
  if (command === 'report') return { state: { language:state.language,step: 'description',photo:state.photo }, reply: { text: prompts.report } };
  if (command === 'track') return { state: { ...stopWebLookup(state), lookup: true }, reply: { text: prompts.track } };
  if (action === 'submit' && state.step !== 'review') return { state, reply: { text: prompts.early } };
  if (state.lookup || state.step === 'reference') {
    if (voiceDigits.test(message)) return {
      state: { ...stopWebLookup(state), lookup: true, voiceReference: message },
      reply: { text: prompts.pin, requestPin: true },
    };
    return { state, reply: { text: prompts.track } };
  }
  if (state.step === 'review') {
    if (/^(yes|submit|confirm|haan|हाँ)[.!]?$/i.test(message) || action === 'submit') {
      const record = await prepareComplaint(state.description, state.locationText, filingDetails(state));
      return { state: {}, record, reply: { text: prompts.saved, ticket: publicRecord(record), followups:true } };
    }
    return { state, reply: { text: prompts.confirm, actions: ['submit', 'cancel'] } };
  }
  if (state.description && message.length > (state.step==='timing'?160:state.step==='impact'?300:200)) {
    return {state,reply:{text:prompts.short+question(state)}};
  }
  if (/\b(?:status|track|update)\b.*\b(?:complaint|ticket|case)\b|\bcomplaint\b.*\bstatus\b|शिकायत.*स्थिति/i.test(message)) {
    return { state: { ...stopWebLookup(state), lookup: true }, reply: { text: prompts.track } };
  }
  if (/^(?:hi|hey|hello|namaste|नमस्ते)[!. ]*$/i.test(message)) return { state, reply: { text: prompts.help } };
  const next=interview(state,message);
  return {state:next,reply:webPrompt(next)};
}

function webPrompt(next) {
  const review=localQuestion(next.language,'review')||(next.language==='hi'?'क्या ये बातें सही हैं?':next.language==='ur'?'کیا یہ معلومات درست ہیں؟':'Submit this complaint?');
  return next.step==='review'
    ? {text:summary(next)+'\n\n'+review,actions:['submit','cancel']}
    : {text:question(next),question:next.step,...(optional(next.step)&&{skip:skipLabel(next)})};
}

export async function savedTurn(session, requestId, db = store) {
  const { rows: [row] } = await db.query(
    'SELECT data FROM pramaan_replies WHERE session = $1 AND id = $2', [session, requestId]);
  return row?.data;
}

export async function sendTurn(session, requestId, message, action, input) {
  const telegram=session.startsWith('telegram:');
  const attaching=action==='photo' || action==='remove-photo';
  const acceptsPhoto=draft=>!draft?.lookup&&!draft?.voiceReference&&(telegram?draft?.step==='review':
    ['description','location','site','timing','impact','review','correct'].includes(draft?.step)||(!draft?.step&&input?.begin===true&&action==='photo'));
  const stale=()=>{throw Object.assign(new Error('Open a complaint draft before attaching a photo.'),{status:409});};
  let cleaned, version;
  if (attaching) {
    const existing=await savedTurn(session,requestId);
    if (existing) return existing;
    const {rows:[draft]}=await store.query('SELECT data,touched FROM pramaan_sessions WHERE id=$1',[session]);
    if (!acceptsPhoto(draft?.data)) stale();
    version=draft?.touched;
    // Do expensive work before taking a database connection or locking the draft.
    if (action==='photo') cleaned=await scanPhoto(input?.photo);
  }
  return store.transaction(async tx => {
    await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['pramaan:session:' + session]);
    const existing = await savedTurn(session, requestId, tx);
    if (existing) return existing;
    const { rows: [current] } = await tx.query('SELECT data,touched FROM pramaan_sessions WHERE id = $1', [session]);
    const state = current?.data ?? {};
    if(!telegram&&input?.language) state.language=input.language;
    const now = Date.now();
    let turn;
    if (attaching) {
      if (version!==current?.touched || !acceptsPhoto(state)) stale();
      if (!current && cleaned) await tx.query('INSERT INTO pramaan_sessions VALUES ($1,$2,$3)',[session,JSON.stringify({step:'description'}),now]);
      if (cleaned) await tx.query(`INSERT INTO pramaan_draft_photos VALUES ($1,$2,$3)
        ON CONFLICT (session) DO UPDATE SET photo=EXCLUDED.photo,expires=EXCLUDED.expires`,[session,cleaned,now+86400000]);
      else await tx.query('DELETE FROM pramaan_draft_photos WHERE session=$1',[session]);
      const next={...state,step:state.step||'description',photo:Boolean(cleaned)};
      turn={state:next,reply:telegram?photoReview(next):{photo:next.photo}};
    } else turn = telegram
      ? await nextTelegramTurn(state, message, { findComplaint: id => complaintUpdate(id, tx), prepareComplaint }, input)
      : await nextTurn(tx, state, message, action, input?.voicePin);
    if (telegram && state.dialect && !turn.state.dialect) turn.state.dialect=state.dialect;
    if (telegram && state.speechLanguage && !turn.state.speechLanguage) turn.state.speechLanguage=state.speechLanguage;
    if (state.photo && !attaching && !turn.state.photo) {
      const {rows:[file]}=await tx.query('DELETE FROM pramaan_draft_photos WHERE session=$1 RETURNING photo,expires',[session]);
      if (turn.record) {
        if (!file || Number(file.expires)<=now) {
          const next={...state,photo:false};
          const reply=telegram?photoReview(next):{text:'Submit this complaint?',actions:['submit','cancel'],photo:false};
          reply.text=(next.language==='hi'?'फ़ोटो की समय सीमा समाप्त हुई। दोबारा फ़ोटो भेजें या बिना फ़ोटो के पुष्टि करें।':'Photo expired. Attach it again or confirm without a photo.')+'\n\n'+reply.text;
          turn={state:next,reply};
        } else {
          cleaned=file.photo;
          turn.record.hasPhoto=true;
          turn.reply.text+=state.language==='ur'?'\nتصویر منسلک ہے۔':uiLanguage(state.language)==='hi'?'\nफ़ोटो संलग्न है।':'\nPhoto attached.';
        }
      }
    }
    if (!telegram && turn.state.photo) turn.reply.photo=true;
    if (turn.record) {
      if (telegram) {
        turn.record.contact=session;
        turn.state.callbackOffer={id:turn.record.id,expires:now+600000};
        turn.reply.contactChoice=state.language==='ur'?'اپنا نمبر شیئر کریں':uiLanguage(state.language)==='hi'?'अपना नंबर साझा करें':'Share my number';
        turn.reply.text+='\n\n'+(state.language==='ur'?'شکایت کے بارے میں افسر کس موبائل نمبر پر رابطہ کر سکتے ہیں؟ چاہیں تو نیچے اپنا نمبر شیئر کریں۔':uiLanguage(state.language)==='hi'?'इस शिकायत के लिए अधिकारी आपसे किस मोबाइल नंबर पर संपर्क कर सकते हैं? चाहें तो नीचे अपना नंबर साझा करें।':'Which mobile number can the assigned officer use to contact you about this complaint? You can share yours below or skip this step.');
      }
      else turn.record.owner=webOwner(session);
      await insertComplaint(tx, turn.record);
      if (turn.record.hasPhoto) await tx.query('INSERT INTO pramaan_report_photos VALUES ($1,$2)',[turn.record.id,cleaned]);
    }
    if (turn.reply.telegramReceipt) {
      const {rows:[row]}=await tx.query(`SELECT c.data FROM pramaan_complaints c JOIN pramaan_voice_receipts v
        ON v.complaint_id=c.id WHERE v.reference=$1 FOR UPDATE OF c`,[turn.reply.ticket.id]);
      if (row) {
        row.data.owner=webOwner(session);
        row.data.voiceRef=turn.reply.ticket.id;
        turn.reply.ticket.telegramLinked=Boolean(row.data.contact);
        turn.reply.ticket.callbackSaved=Boolean(row.data.callback);
        turn.reply.ticket.copyLinked=Boolean(row.data.copyContact);
        if (!row.data.follow && !row.data.feedback && !['Resolved','Not confirmed'].includes(row.data.status))
          schedule(row.data,Date.parse(estimate(row.data)) || now);
        await save(tx,row.data);
      }
    }
    if (turn.state.step || turn.state.language || turn.state.lookup || turn.state.telegramReceipt || turn.state.callbackOffer) {
      await tx.query(`INSERT INTO pramaan_sessions (id, data, touched) VALUES ($1, $2, $3)
        ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, touched = EXCLUDED.touched`,
      [session, JSON.stringify(turn.state), now]);
    } else {
      await tx.query('DELETE FROM pramaan_sessions WHERE id = $1', [session]);
    }
    await tx.query('INSERT INTO pramaan_replies VALUES ($1, $2, $3, $4)',
      [session, requestId, JSON.stringify(turn.reply), now]);
    return turn.reply;
  });
}
