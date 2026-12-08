import { signals } from './triage.mjs';
import { dateLabel } from './followups.mjs';
import { advance, interview, languageOf, optional, question, skipLabel, summary, filingDetails } from './interview.mjs';
import { refusesFiling, unsafeInstruction } from './intake.mjs';

const copy = {
  en: {
    welcome: 'Hello, I’m Pramaan, the civic complaint assistant for Kanpur Nagar.',
    menu: 'Would you like to register a new complaint or get an update on an existing complaint?',
    report: 'Register a complaint',
    track: 'Track a complaint',
    help: 'You can report drinking water, sanitation, electricity, roads, ration, or Anganwadi issues in Kanpur Nagar.',
    description: 'What happened? Describe the issue in your own words. Please leave out personal identifiers and account details.',
    location: 'Where did this happen? A neighbourhood, village, or public landmark is enough.',
    locationLimit: 'Please enter just the locality or a public landmark, in 200 characters or fewer.',
    timing: 'When did this happen or start? “A few days ago” is fine.',
    timingLimit: 'Please use a short time estimate, or choose Not sure.',
    skipTiming: 'Not sure',
    review: 'Does this look right? Choose Submit complaint to save it, Edit complaint to correct it, or Cancel.',
    reportLabel: 'Issue',
    locationLabel: 'Locality',
    timingLabel: 'When',
    confirm: 'Submit complaint',
    voiceConfirm: 'Use the Submit complaint button or type “submit” to confirm.',
    edit: 'Edit complaint',
    cancel: 'Cancel',
    cancelled: 'Your draft is cleared. You can start a new report or track a complaint.',
    saved: 'Your complaint is saved in Pramaan. Keep the reference below to check its status. We’ll follow up here to verify the work.',
    lookup: 'Enter your exact Pramaan reference. You can use PRM-DEMO to see a sample update.',
    voiceLookup: 'For an eight-digit reference from a call, use Track complaint on the Pramaan website. Enter the tracking PIN privately there.',
    missing: 'I couldn’t find a complaint with that reference. Check it and try again.',
    status: 'Here’s the latest recorded status for your complaint.',
    sample: 'Here’s a sample complaint update.',
    statusLabel: 'Status',
    privacy: 'Please remove private details such as a phone number, Aadhaar, OTP, password, or bank details, then resend your message.',
    scope: 'I can help with Kanpur Nagar civic complaints and their recorded status.',
    emergency: 'Keep away from the danger and call 112 now if it’s safe to do so. Pramaan cannot dispatch emergency responders.',
    emergencyLocation: 'When you are safe, you can share the locality if you still want to file a civic complaint.',
  },
  hi: {
    welcome: 'नमस्ते, मैं प्रमाण हूँ, कानपुर नगर का शिकायत सहायक।',
    menu: 'क्या आप नई शिकायत दर्ज करना चाहते हैं या पहले से दर्ज शिकायत की स्थिति जानना चाहते हैं?',
    report: 'नई शिकायत',
    track: 'शिकायत की स्थिति',
    help: 'आप कानपुर नगर में पीने के पानी, सफ़ाई, बिजली, सड़क, राशन या आँगनवाड़ी की समस्या बता सकते हैं।',
    description: 'क्या हुआ? अपने शब्दों में बताइए। निजी पहचान या खाते की जानकारी न भेजें।',
    location: 'यह कहाँ हुआ? मोहल्ला, गाँव या पास की कोई सार्वजनिक जगह बताइए।',
    locationLimit: 'केवल मोहल्ले, गाँव या सार्वजनिक जगह का नाम लिखें। इसे 200 अक्षरों तक रखें।',
    timing: 'यह कब हुआ या कब से हो रहा है? “कुछ दिन पहले” जैसा अंदाज़ा भी ठीक है।',
    timingLimit: 'समय का छोटा-सा अंदाज़ा दें या पता नहीं चुनें।',
    skipTiming: 'पता नहीं',
    review: 'क्या ये बातें सही हैं? शिकायत दर्ज करें, सुधारें, या रद्द करें चुनें।',
    reportLabel: 'समस्या',
    locationLabel: 'जगह',
    timingLabel: 'समय',
    confirm: 'शिकायत दर्ज करें',
    voiceConfirm: 'पुष्टि करने के लिए शिकायत दर्ज करें बटन दबाएँ या “शिकायत दर्ज करें” लिखकर भेजें।',
    edit: 'शिकायत सुधारें',
    cancel: 'रद्द करें',
    cancelled: 'आपने शिकायत का मसौदा रद्द कर दिया है। आप नई शिकायत दर्ज कर सकते हैं या स्थिति देख सकते हैं।',
    saved: 'आपकी शिकायत प्रमाण में दर्ज हो गई है। स्थिति देखने के लिए नीचे दिया नंबर रखें। काम की पुष्टि के लिए हम यहीं पूछेंगे।',
    lookup: 'अपना पूरा प्रमाण शिकायत नंबर भेजें। उदाहरण देखने के लिए PRM-DEMO भेजें।',
    voiceLookup: 'कॉल पर मिला आठ अंकों का नंबर देखने के लिए प्रमाण वेबसाइट पर Track complaint खोलें। ट्रैकिंग पिन वहीं निजी तौर पर डालें।',
    missing: 'इस नंबर से शिकायत नहीं मिली। नंबर जाँचकर दोबारा भेजें।',
    status: 'यह आपकी शिकायत की दर्ज स्थिति है।',
    sample: 'यह शिकायत की स्थिति का उदाहरण है।',
    statusLabel: 'स्थिति',
    privacy: 'फ़ोन नंबर, आधार, OTP, पासवर्ड या बैंक की जानकारी हटाकर संदेश दोबारा भेजें।',
    scope: 'मैं कानपुर नगर की नागरिक शिकायतों और उनकी दर्ज स्थिति में मदद कर सकता हूँ।',
    emergency: 'खतरे से दूर रहें। अगर सुरक्षित हो तो अभी 112 पर कॉल करें। प्रमाण आपातकालीन मदद नहीं भेज सकता।',
    emergencyLocation: 'जब आप सुरक्षित हों, तब शिकायत दर्ज करवाने के लिए मोहल्ले या गाँव का नाम बता सकते हैं।',
  },
};

const hindiStatuses = {
  'Site visited': 'अधिकारी ने स्थल का निरीक्षण किया',
  'Awaiting confirmation': 'आपकी पुष्टि बाकी है',
  'Not confirmed': 'पुष्टि नहीं हुई',
  'Disputed': 'जिला प्रमुख की समीक्षा बाकी है',
  'Resolved': 'समाधान हो गया है',
  'In progress': 'काम जारी है',
  'Queued for review': 'समीक्षा के लिए कतार में',
  'Needs review': 'समीक्षा बाकी है',
  'Priority review': 'प्राथमिकता से समीक्षा',
};
copy.ur = {...copy.en, welcome:'السلام علیکم، میں پرمان ہوں۔',menu:'نئی شکایت درج کرنا چاہتے ہیں یا پہلے سے درج شکایت کی صورت حال جاننا چاہتے ہیں؟', report:'نئی شکایت',track:'شکایت کی صورت حال',description:'کیا ہوا؟ ذاتی معلومات نہ بھیجیں۔',privacy:'فون نمبر اور شناختی معلومات ہٹا کر دوبارہ بھیجیں۔', location:'یہ کہاں ہوا؟ محلہ یا گاؤں بتائیں۔', review:'کیا یہ درست ہے؟ شکایت درج کریں، ترمیم کریں یا منسوخ کریں۔', confirm:'شکایت درج کریں',edit:'ترمیم کریں',cancel:'منسوخ کریں',saved:'آپ کی شکایت درج ہو گئی۔ یہ نمبر محفوظ رکھیں۔',voiceConfirm:'تصدیق کے لیے شکایت درج کریں کا بٹن دبائیں۔',emergency:'خطرے سے دور رہیں اور محفوظ ہونے پر 112 پر کال کریں۔',emergencyLocation:'محفوظ ہونے پر محلہ یا گاؤں بتائیں۔'};
const referencePattern = /\bPRM-(?:[A-F0-9]{16}|DEMO)\b/i;
const statusRequest = /\b(?:status|track|update)\b.*\b(?:complaint|ticket|case)\b|\bcomplaint\b.*\bstatus\b|शिकायत.*स्थिति/i;
const privateDetails = /(?<!\d)(?:\d[ -]?){9,15}\d(?!\d)|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\botp\b|\bpin\b|\baadhaar\b|\bpassword\b|आधार|ओटीपी|पासवर्ड)\s*(?:number\s*)?(?:is\s+|है\s*|[=:]\s*)[\w\p{L}]+/iu;
const acknowledgement = /^(?:ok|okay|yes|no|thanks|thank you|जी|हाँ|हां|नहीं|ठीक है|धन्यवाद)$/iu;

export function containsPrivateDetails(text) {
  return privateDetails.test(text.replace(referencePattern, '').replace(/[०-९۰-۹٠-٩]/gu,d=>String(d.charCodeAt(0)-(d>='०'?0x966:d>='۰'?0x6f0:0x660))));
}

const dangerButton={en:'Immediate danger',hi:'अभी खतरा है',ur:'فوری خطرہ ہے'};
const privateButton={en:'Keep this restricted',hi:'शिकायत गोपनीय रखें',ur:'شکایت خفیہ رکھیں'};
const startActions = [`${copy.hi.report} / ${copy.en.report}`, `${copy.hi.track} / ${copy.en.track}`];
const commands = {
  'نئی شکایت':'report','شکایت کی صورت حال':'track','شکایت درج کریں':'confirm','ترمیم کریں':'edit','منسوخ کریں':'cancel',
  '/start': 'start', '/report': 'report', '/track': 'track', '/help': 'help',
  '/cancel': 'cancel', '/submit': 'confirm', '/edit': 'edit',
  'hello': 'start', 'hi': 'start', 'namaste': 'start', 'नमस्ते': 'start',
  'report an issue': 'report', 'register a complaint': 'report', 'नई शिकायत': 'report',
  'track a complaint': 'track', 'complaint status': 'track', 'शिकायत की स्थिति': 'track',
  'submit complaint': 'confirm', 'submit': 'confirm', 'confirm': 'confirm', 'yes': 'confirm',
  'शिकायत दर्ज करें': 'confirm', 'हाँ, दर्ज करें': 'confirm', 'हाँ': 'confirm',
  'edit complaint': 'edit', 'edit': 'edit', 'शिकायत सुधारें': 'edit', 'सुधारें': 'edit',
  'cancel': 'cancel', 'रद्द करें': 'cancel',
  [startActions[0].toLowerCase()]: 'report', [startActions[1].toLowerCase()]: 'track',
};

function review(state, t) {
  if (containsPrivateDetails(summary(state))) {
    return { text: t.privacy, choices: [t.edit, t.cancel] };
  }
  const details = [summary(state)];
  if(state.restricted) details.push(privateButton[state.language]||privateButton.en);
  if(t===copy.ur) details.push(state.photo?'تصویر منسلک ہے۔ ہٹانے کے لیے /removephoto بھیجیں۔':'چاہیں تو ایک تصویر بھیجیں، زیادہ سے زیادہ 2 MB۔');
  else details.push(state.photo
    ? (t===copy.hi?'जाँची हुई फ़ोटो जुड़ी है। हटाने के लिए /removephoto भेजें।':'Scanned photo attached. Send /removephoto to remove it.')
    : (t===copy.hi?'चाहें तो अब एक फ़ोटो भेजें (2 MB तक)। चेहरे या निजी जानकारी न दिखाएँ।':'Optional: send one photo now (up to 2 MB). Avoid faces and private details.'));
  return { text: `${details.join('\n\n')}\n\n${t.review}`, choices: [t.confirm, t.edit, t.cancel] };
}

function prompt(state, t) {
  if (state.lookup || state.step === 'reference') return { text: t.lookup, choices: [t.cancel] };
  if (state.step === 'review') return review(state, t);
  if (optional(state.step) || state.step==='location') return {question:state.step,text:question(state),choices:optional(state.step)?[skipLabel(state),t.cancel]:[t.cancel]};
  if (state.step === 'description') return { text: t.description, choices: [t.cancel] };
  return { text: t.menu, choices: [t.report, t.track] };
}

function statusLine(ticket, language) {
  const status = language === 'hi' ? hindiStatuses[ticket.status] || ticket.status : ticket.status;
  const estimate = ticket.dueAt ? '\n' + (language === 'hi' ? 'अनुमानित समाधान' : 'Estimated completion') + ' · ' + dateLabel(ticket.dueAt,language) : '';
  const review = ticket.review ? '\n'+(language==='hi'?'प्राथमिकता समीक्षा':'Priority review')+' · '+ticket.review : '';
  const hint = ticket.sample || ['Resolved','Awaiting confirmation'].includes(ticket.status) ? '' :
    '\n'+(language==='hi'?'प्राथमिकता बदलने का अनुरोध':'Request priority review')+'\n/priority '+ticket.id+' '+(language==='hi'?'<कारण>':'<what changed>');
  return `${ticket.id}\n${copy[language].statusLabel} · ${status}${estimate}${review}${hint}`;
}

export const photoReview = state => review(state,copy[state.language]||copy.en);

export async function nextTelegramTurn(state, raw, { findComplaint, prepareComplaint }, { voice = false, detectedLanguage } = {}) {
  const message = raw.normalize('NFKC').trim();
  const normalized = message.toLowerCase().replace(/[.!?।]+$/, '');
  const languageChoice = /^(?:urdu|اردو|उर्दू)$/iu.test(normalized)?'ur':/^(?:हिंदी|हिन्दी)(?: में)?$|^hindi(?:,? please)?$/.test(normalized) ? 'hi'
    : /^(?:अंग्रेज़ी|अंग्रेजी)(?: में)?$|^english(?:,? please)?$/.test(normalized) ? 'en' : null;
  const language = languageChoice || state.language || detectedLanguage || languageOf(message);
  const t = copy[language];
  const current = { ...state };
  if (!current.language && (detectedLanguage || language!=='en' && !message.includes(' / '))) current.language = language;
  const commandKey = normalized.startsWith('/') ? normalized.split(/[@\s]/, 1)[0] : normalized;
  const command = Object.hasOwn(commands, commandKey) ? commands[commandKey]
    : statusRequest.test(normalized) || /(?:पुरानी|पहले|दर्ज).*शिकायत.*(?:अपडेट|जाननी|जानना)|शिकायत.*अपडेट|^status$/iu.test(message) ? 'track'
    : /^(?:मुझे )?(?:एक )?नई शिकायत (?:दर्ज )?करनी है$|^(?:i (?:want|need) to )?(?:file|register|report) (?:a |an )?(?:new )?(?:complaint|issue)$/iu.test(normalized) ? 'report' : undefined;
  const reference = message.match(referencePattern)?.[0].toUpperCase();

  if (languageChoice) {
    current.language = language;
    current.speechLanguage = language;
    return { state: current, reply: prompt(current, t) };
  }
  if (command === 'cancel' || refusesFiling(message)) {
    return { state: { language: current.language }, reply: { text: t.cancelled, choices: [t.report, t.track] } };
  }
  if (command === 'start' && !current.language) {
    return { state: current, reply: {
      text: `${copy.hi.welcome}\n${copy.hi.menu}\n\n${copy.en.welcome}\n${copy.en.menu}`,
      choices: [...startActions, 'हिंदी', 'English', 'اردو'],
    } };
  }
  if (command === 'start') {
    return { state: current, reply: { text: `${t.welcome}\n\n${t.menu}`, choices: [t.report, t.track] } };
  }
  if (command === 'help') {
    const next = prompt(current, t);
    return { state: current, reply: { ...next, text: `${t.help}\n\n${next.text}` } };
  }
  if (unsafeInstruction(message) || (normalized.startsWith('/') && !command)) return { state: current, reply: { text: t.scope } };
  if(current.description&&!current.lookup&&Object.values(privateButton).includes(message)){
    const next={...current,restricted:true};
    const reply=prompt(next,t);
    return {state:next,reply:{...reply,text:(language==='hi'?'शिकायत गोपनीय रखी जाएगी।':language==='ur'?'شکایت خفیہ رکھی جائے گی۔':'Access to this report will be restricted.')+'\n\n'+reply.text}};
  }
  const danger = signals(message).priority === 'emergency'||Object.values(dangerButton).includes(message);
  if (!danger && !reference && /(?:^|\s)[0-9०-९]{8}(?:\s|$)/u.test(normalized)) {
    return { state: current, reply: { text: t.voiceLookup, webTracking: true } };
  }
  if (containsPrivateDetails(message)) {
    const text = danger ? `${t.emergency}\n\n${t.privacy}` : t.privacy;
    return { state: current, reply: { text } };
  }

  if (reference) {
    const ticket = await findComplaint(reference);
    const next = { ...current, lookup: !ticket };
    if (next.step === 'reference') delete next.step;
    const text = ticket ? `${ticket.sample ? t.sample : t.status}\n\n${statusLine(ticket, language)}` : t.missing;
    const continuation = prompt(next, t);
    return { state: next, reply: {
      text: next.step ? `${text}\n\n${continuation.text}` : text, choices: continuation.choices,
    } };
  }
  if (command === 'track') {
    const next = { ...current, lookup: true };
    return { state: next, reply: prompt(next, t) };
  }
  if (command === 'report' || command === 'edit') {
    delete current.lookup;
    if (command === 'edit' || !current.step || current.step === 'reference') {
      return { state: { language: current.language, step: 'description' }, reply: { text: t.description, choices: [t.cancel] } };
    }
    return { state: current, reply: prompt(current, t) };
  }
  if (danger) {
    if (current.description) {
      const next=advance({...current,impact:[current.impact,message].filter(Boolean).join('\n'),emergency:true});
      const reply=prompt(next,t);
      return {state:next,reply:{...reply,text:t.emergency+'\n\n'+reply.text}};
    }
    const next = { language: current.language, step: 'location', description: message, emergency: true };
    return { state: next, reply: { text: `${t.emergency}\n\n${t.emergencyLocation}`, choices: [t.cancel] } };
  }
  if (current.lookup || current.step === 'reference') return { state: current, reply: prompt(current, t) };
  if (current.step === 'review') {
    if (command !== 'confirm') return { state: current, reply: review(current, t) };
    if (voice) return { state: current, reply: { text: t.voiceConfirm, choices: [t.confirm, t.edit, t.cancel] } };
    if (containsPrivateDetails(summary(current))) {
      return { state: { language: current.language, step: 'description' }, reply: { text: t.privacy, choices: [t.cancel] } };
    }
    const record = await prepareComplaint(current.description, current.locationText, filingDetails(current));
    return { state: { language: current.language }, record, reply: {
      text: `${t.saved}\n\n${statusLine(record, language)}`, choices: [t.track, t.report], webTracking: true,
    } };
  }
  if (command === 'confirm' || (!optional(current.step) && acknowledgement.test(normalized))) return { state: current, reply: prompt(current, t) };
  if (current.description && current.description.normalize('NFKC').replace(/[.!?।]+$/,'').toLowerCase()===normalized)
    return {state:current,reply:prompt(current,t)};
  if (current.description && message.length>(current.step==='timing'?160:current.step==='impact'?300:200))
    return {state:current,reply:{...prompt(current,t),text:current.step==='timing'?t.timingLimit:current.step==='impact'?t.description:t.locationLimit}};
  const next=interview(current,message);
  const reply=prompt(next,t);
  if(voice && !current.description && next.step!=='review'){
    const heard=language==='hi'?'मैंने यह सुना':language==='ur'?'میں نے یہ سنا':'I heard';
    const correct=language==='hi'?'गलत सुना तो /edit भेजकर दोबारा बताइए।':language==='ur'?'غلط ہے تو /edit بھیج کر دوبارہ بتائیں۔':'If that’s wrong, send /edit and describe it again.';
    reply.text=heard+' — “'+message+'”\n'+correct+'\n\n'+reply.text;
    reply.choices=[...reply.choices.slice(0,-1),dangerButton[language],privateButton[language],t.edit,t.cancel];
  }
  return {state:next,reply};
}
