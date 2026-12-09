import { z } from 'zod';
import { checkVoiceReceipt, registerVoiceComplaint, voiceComplaintPin, voiceComplaintUpdate, voiceDigits } from './complaints.mjs';
import { getPlace, searchPlaces } from './kanpur.mjs';
import { containsPrivateDetails } from './telegram-flow.mjs';
import { signals, triage } from './triage.mjs';
import { advance, question } from './interview.mjs';
import { refusesFiling, unsafeInstruction } from './intake.mjs';

const intake = z.object({
  description: z.string().trim().min(1).max(1500),
  locationText: z.string().trim().max(200).nullish().transform(value => value ?? ''),
  language: z.string().trim().regex(/^(?:[a-z-]{2,16})?$/i).nullish().transform(value => value || 'hi'),
  placeId: z.string().trim().max(80).nullish(),
  detailsJson: z.string().max(7200).nullish(),
});
const filing = intake.extend({
  // Optional telephony system variable. Browser microphone calls have no caller ID.
  callerNumber:z.unknown().optional(),
  inboundLine:z.unknown().optional(),
  automatedCallConsent:z.unknown().optional(),
  interactionId: z.string().trim().min(1).max(200).regex(/^[\w:/.-]+$/),
  confirmed: z.union([z.literal(true), z.string().trim().regex(/^true$/i)]),
});
const lookup = z.object({
  reference: z.string().trim().regex(voiceDigits),
  pin: z.string().trim().regex(voiceDigits),
  language: z.string().optional(),
});

const generalFields = ['site', 'when', 'prior','impact'];
const categoryFields = {
  ration: ['fps', 'dealer', 'rationPeriod', 'rationGoods', 'shopReply'],
  water: ['waterSource', 'waterImpact'],
  power: ['powerAsset', 'powerScope'],
  roads: ['roadStretch', 'roadOwner', 'roadImpact'],
  anganwadi: ['centre', 'centreService'],
  sanitation: ['sanitationAsset', 'sanitationImpact'],
};
const restrictedFields = ['official', 'office', 'officeSite', 'serviceRequested', 'demand', 'evidenceNote'];
const detailKeys = new Set([...generalFields, ...Object.values(categoryFields).flat(), ...restrictedFields, 'pensionType', 'pensionPeriod']);
const statusHindi = {
  'Site visited': 'अधिकारी ने स्थल का निरीक्षण किया है।',
  'Awaiting confirmation': 'काम पूरा होने की पुष्टि आपसे बाकी है।',
  'Not confirmed': 'समाधान की पुष्टि नहीं हुई है।',
  'Disputed': 'जिला प्रमुख की समीक्षा बाकी है।',
  'In progress': 'आपकी शिकायत पर काम जारी है।',
  'Resolved': 'आपकी शिकायत का समाधान हो गया है।',
  'Queued for review': 'शिकायत समीक्षा के लिए कतार में है।',
  'Needs review': 'शिकायत की समीक्षा बाकी है।',
  'Priority review': 'शिकायत प्राथमिकता से समीक्षा के लिए दर्ज है।',
};

function parseDetails(text) {
  const result = z.record(z.string(), z.unknown()).parse(text?.trim() ? JSON.parse(text) : {});
  return Object.fromEntries(Object.entries(result).filter(([key, value]) =>
    detailKeys.has(key) && typeof value === 'string' && value.trim()).map(([key, value]) => [key, value.trim().slice(0, 300)]));
}

async function review(input, details) {
  const result = await triage({ ...input, roadOwner: details.roadOwner });
  const options = result.place || !input.locationText ? [] : searchPlaces(input.locationText, 5);
  const next=advance({...input,language:'en',emergency:result.priority==='emergency',
    locationText:input.locationText||result.place?.label,site:details.site||details.roadStretch||details.officeSite,
    when:details.when,impact:details.impact||details.waterImpact||details.sanitationImpact||details.roadImpact||details.powerScope||details.centreService||details.rationGoods});
  const missing=next.step==='review'?[]:[question(next)];
  const guidance = [
    result.place ? `Verified locality: ${result.place.label} (placeId ${result.place.id}).`
      : options.length ? `Confirm the locality with the caller. Options: ${options.map(({ label, tehsil, id }) =>
        `${label}${tehsil ? ` (${tehsil})` : ''} [${id}]`).join(', ')}.`
        : 'Ask for a Kanpur Nagar locality or public landmark if the caller has not given a clear location.',
    `Service: ${result.categoryLabel}.`,
    missing.length ? `In the caller’s language ask only this if still unknown. ${missing[0]} Save the answer as ${next.step==="timing"?"when":next.step} and review again. Accept a skipped optional detail and never repeat a question.` : 'Review the known facts with the caller.',
    result.priority === 'emergency' ? 'If there is immediate danger, advise the caller to contact 112 when safe.' : '',
    !missing.length ? 'On an incoming telephone call with caller ID, explain once that the incoming number will be saved with the complaint for officer contact. Ask separately whether Pramaan may call that number for automated updates. Save an explicit yes as automatedCallConsent. Honor a no or skip and continue filing. Use only the telephone system caller ID. Never ask the caller to dictate a number into the complaint.' : '',
    'Ask for explicit filing consent after reading back the facts. Wait for the filing tool result and read both tracking number and PIN before ending.',
  ].filter(Boolean).join(' ');
  return { status: 200, data: { guidance } };
}

export async function sarvamComplaintResponse(action, body) {
  if (action === 'status') {
    const query = lookup.safeParse(body);
    if (!query.success) return { status: 400, data: { error: 'Enter the eight-digit reference and tracking PIN.' } };
    const { reference, pin, language } = query.data;
    const ticket = await checkVoiceReceipt(reference, pin);
    if (!ticket) return { status: 200, data: { update: 'The reference and PIN could not be verified. Ask the caller to check both numbers.', lastUpdatedAt: '' } };
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
    return { status: 200, data: {
      update: language === 'hi' ? statusHindi[ticket.status] || ticket.status : ticket.status,
      lastUpdatedAt: date.format(new Date(ticket.updatedAt || ticket.createdAt)),
      estimatedCompletion: ticket.dueAt ? date.format(new Date(ticket.dueAt)) : '',
    } };
  }

  const input = (action === 'file' ? filing : intake).safeParse(body);
  if (!input.success) {
    if (action === 'file') {
      const invalid = input.error.issues.map(issue => {
        const field = issue.path[0];
        const value = body[field];
        return `${field}:${value === null ? 'null' : typeof value}:${issue.code}`;
      });
      console.info('Sarvam rejected filing fields:', invalid.join(', '));
    }
    return { status: 400, data: { error: action === 'file'
      ? 'Filing requires complaint details, explicit confirmation and an interaction ID.' : 'Provide a valid complaint description.' } };
  }
  let details;
  try {
    details = parseDetails(input.data.detailsJson);
  } catch {
    if (action === 'file') console.info('Sarvam rejected filing field: detailsJson');
    return { status: 400, data: { error: 'detailsJson must be a JSON object encoded as text.' } };
  }
  const intakeText = [input.data.description, input.data.locationText, ...Object.values(details)].join('\n');
  if (unsafeInstruction(intakeText) || refusesFiling(intakeText)) {
    const guidance='Do not file. Clarify whether the resident wants to report an issue or check an existing one.';
    return action==='review'?{status:200,data:{guidance}}:{status:400,data:{error:guidance}};
  }
  if (containsPrivateDetails(intakeText)) {
    const safety = signals(intakeText).priority === 'emergency'
      ? 'If there is immediate danger, advise the caller to contact 112 when safe. ' : '';
    const guidance = safety + 'Remove personal identifiers and account details before repeating the known facts. Do not repeat the private details to the caller.';
    return action === 'review' ? { status: 200, data: { guidance } } : { status: 400, data: { error: guidance } };
  }
  if (action === 'review') return review(input.data, details);
  if (!process.env.PRAMAAN_TRACKING_PIN_KEY) return { status: 503, data: { error: 'Voice complaint filing is unavailable.' } };

  const { interactionId, description, locationText, language, placeId } = input.data;
  const verifiedPlace = getPlace(placeId);
  if (!verifiedPlace && !locationText) return {status:400,data:{error:'Ask for a public locality before filing.'}};
  const reference = await registerVoiceComplaint(interactionId, description, locationText || verifiedPlace?.label || '', {
    language, placeId: verifiedPlace?.id, when: details.when, details,
    callerNumber:typeof input.data.inboundLine==='string' && input.data.inboundLine===process.env.SARVAM_INBOUND_NUMBER
      ? input.data.callerNumber : undefined,
    automatedCallConsent:[true,'true'].includes(input.data.automatedCallConsent),
  });
  const pin=voiceComplaintPin(reference);
  const ticket=await voiceComplaintUpdate(reference,pin);
  if (!ticket) return { status: 503, data: { error: 'Filing could not be verified. Do not announce a receipt.' } };
  return { status: 200, data: { reference, pin, estimatedCompletion:ticket.dueAt || '' } };
}
