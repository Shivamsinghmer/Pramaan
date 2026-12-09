import { languages, localQuestion, serviceQuestion, uiLanguage } from '../shared/chat-languages.mjs';
import { localClassification, signals } from './triage.mjs';
import { dateLabel } from './followups.mjs';
import { advance, editDraft, editPrompt, interview, languageOf, optional, question, skipLabel, summary, filingDetails } from './interview.mjs';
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
const aliases=new Map([['हिन्दी','hi'],['उर्दू','ur'],['अंग्रेज़ी','en'],['अंग्रेजी','en'],['ब्रज','bra'],['बुन्देली','bns']]);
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

const voiceChecks = {
  en: {
    heard:'I heard', ask:'Did I understand the problem correctly? Is anyone in immediate danger?',
    caution:'If anyone is in danger, move away and call 112 now.',
    accept:'Correct, no immediate danger', danger:'Correct, immediate danger',
    retry:'If anything is wrong, send a new voice note or choose Edit complaint and type it again.',
    unclear:'I couldn’t identify one service. Describe one problem at a time, or confirm district review if the wording is right.',
    services:{water:'Drinking water',power:'Electricity',roads:'Roads',ration:'Ration',sanitation:'Sanitation',anganwadi:'Anganwadi',other:'District review'},
    urgency:{routine:'Routine',urgent:'Urgent','time-sensitive':'Time-sensitive',emergency:'Possible emergency'},
  },
  hi: {
    heard:'मैंने यह सुना', ask:'क्या समस्या सही समझी? क्या किसी को अभी खतरा है?',
    caution:'अगर अभी खतरा है तो सुरक्षित जगह जाएँ और तुरंत 112 पर कॉल करें।',
    accept:'सही है, अभी खतरा नहीं', danger:'सही है, अभी खतरा है',
    retry:'कुछ गलत है तो नया ऑडियो भेजें या शिकायत सुधारें चुनकर दोबारा लिखें।',
    unclear:'विभाग साफ़ नहीं है। एक बार में एक समस्या बताइए। अगर बात सही है तो ज़िला समीक्षा की पुष्टि कर सकते हैं।',
    services:{water:'पेयजल',power:'बिजली',roads:'सड़क',ration:'राशन',sanitation:'सफ़ाई',anganwadi:'आँगनवाड़ी',other:'ज़िला समीक्षा'},
    urgency:{routine:'सामान्य',urgent:'अत्यावश्यक','time-sensitive':'समय सीमित',emergency:'संभावित आपात स्थिति'},
  },
  ur: {
    heard:'میں نے یہ سنا', ask:'کیا مسئلہ درست ہے؟ کیا کسی کو ابھی خطرہ ہے؟',
    caution:'اگر فوری خطرہ ہے تو محفوظ جگہ جائیں اور فوراً 112 پر کال کریں۔',
    accept:'درست ہے، فوری خطرہ نہیں', danger:'درست ہے، فوری خطرہ ہے',
    retry:'غلطی ہو تو دوبارہ آڈیو بھیجیں یا ترمیم کریں کا انتخاب کر کے لکھیں۔',
    unclear:'محکمہ واضح نہیں۔ ایک مسئلہ بتائیں یا بات درست ہو تو ضلعی جائزے کی تصدیق کریں۔',
    services:{water:'پینے کا پانی',power:'بجلی',roads:'سڑک',ration:'راشن',sanitation:'صفائی',anganwadi:'آنگن واڑی',other:'ضلعی جائزہ'},
    urgency:{routine:'عام',urgent:'فوری','time-sensitive':'وقت محدود',emergency:'ممکنہ ہنگامی حالت'},
  },
};

function checkVoice(state,t) {
  const {language,description,emergency,restricted}=state;
  const v=voiceChecks[language];
  const category=localClassification(description);
  const signal=signals(description);
  const hazard = {
    power:['Is there a fallen wire, fire or electric shock risk?', 'क्या तार गिरा है, आग लगी है या करंट लगने का खतरा है?', 'کیا تار گرا ہے، آگ لگی ہے یا کرنٹ کا خطرہ ہے؟'],
    anganwadi:['Is a child hurt or in danger?', 'क्या कोई बच्चा घायल है या खतरे में है?', 'کیا کوئی بچہ زخمی یا خطرے میں ہے؟'],
    sanitation:/sewer|drain|manhole|सीवर|नाली|नाला|سیور|نالی/iu.test(description)&&['Is anyone trapped or at risk of falling in?', 'क्या कोई फँसा है या गिरने का खतरा है?', 'کیا کوئی پھنسا ہے یا گرنے کا خطرہ ہے؟'],
  }[category]?.[language==='hi'?1:language==='ur'?2:0];
  const routing=[v.services[category||'other'],v.urgency[emergency?'emergency':signal.priority],
    (restricted||signal.sensitive)&&privateButton[language]].filter(Boolean).join(' · ');
  return {
    text:[emergency&&t.emergency,v.heard+' — “'+description+'”',routing,!category&&v.unclear,hazard||v.ask,!emergency&&v.caution,v.retry].filter(Boolean).join('\n\n'),
    choices:[emergency?v.danger:v.accept,...(!emergency?[dangerButton[language]]:[]),
      ...(!restricted&&!signal.sensitive?[privateButton[language]]:[]),t.edit,t.cancel],
  };
}

function prompt(state, t) {
  if (state.lookup || state.step === 'reference') return { text: t.lookup, choices: [t.cancel] };
  if (state.step === 'voiceCheck') return checkVoice(state,t);
  if (state.step === 'correct') return editPrompt(state);
  if (state.step === 'review') return review(state, t);
  if (optional(state.step) || state.step==='location') return {question:state.step,text:localQuestion(state.dialect,state.step)||question(state),choices:optional(state.step)?[skipLabel(state),t.cancel]:[t.cancel]};
  if (state.step === 'description') return { text: localQuestion(state.dialect,'description')||t.description, choices: [t.cancel] };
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
  const name=normalized.replace(/(?: में(?: बात (?:करेंगे|करना है|करें))?|,? please)$/u,'');
  const languageChoice=languages.find(([,native,label])=>[native.normalize('NFKC').toLowerCase(),label.toLowerCase()].includes(name))?.[0]
    || aliases.get(name);
  const language = languageChoice ? uiLanguage(languageChoice) : state.language || detectedLanguage || languageOf(message);
  const t = copy[language];
  const current = { ...state };
  if (!current.language && (detectedLanguage || language!=='en' && !message.includes(' / '))) current.language = language;
  const commandKey = normalized.startsWith('/') ? normalized.split(/[@\s]/, 1)[0] : normalized;
  const command = Object.hasOwn(commands, commandKey) ? commands[commandKey]
    : statusRequest.test(normalized) || /(?:पुरानी|पहले|दर्ज).*शिकायत.*(?:अपडेट|जाननी|जानना)|शिकायत.*अपडेट|^status$/iu.test(message) ? 'track'
    : /^(?:मुझे )?(?:एक )?नई शिकायत (?:दर्ज )?करनी है$|^(?:i (?:want|need) to )?(?:file|register|report) (?:a |an )?(?:new )?(?:complaint|issue)$/iu.test(normalized) ? 'report' : undefined;
  const reference = message.match(referencePattern)?.[0].toUpperCase();

  if ((command === 'start' && !reference) || ['नमस्कार','سلام'].includes(normalized)) {
    return { state: {...state}, reply: {
      text: 'नमस्ते, मैं प्रमाण हूँ। आप किस भाषा या बोली में बात करना चाहेंगे?\nWhich language would you prefer?\nآپ کس زبان میں بات کرنا چاہیں گے؟',
      choices: languages.map(([,native])=>native),
    }};
  }
  if (languageChoice) {
    current.dialect=languageChoice;
    current.language = language;
    current.speechLanguage = language;
    if(!current.step&&!current.lookup) return {state:current,reply:{text:serviceQuestion(languageChoice),choices:[t.report,t.track]}};
    return { state: current, reply: prompt(current, t) };
  }
  if (command === 'cancel' || refusesFiling(message)) {
    return { state: { language: current.language }, reply: { text: t.cancelled, choices: [t.report, t.track] } };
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
  if (!current.lookup && (!command || command==='edit' || current.step==='correct' && command==='confirm')) {
    const edit=editDraft(current,command==='confirm'?'':message,{begin:command==='edit',danger});
    if (edit) {
      const reply=edit.reply || review(edit.state,t);
      if (danger) reply.text=t.emergency+'\n\n'+reply.text;
      return {state:edit.state,reply};
    }
  }
  if (command === 'report' || command === 'edit') {
    delete current.lookup;
    if (command === 'edit' || !current.step || current.step === 'reference') {
      return { state: { language: current.language, restricted:current.restricted, flagged:current.flagged, step: 'description' }, reply: { text: localQuestion(current.dialect,'description')||t.description, choices: [t.cancel] } };
    }
    return { state: current, reply: prompt(current, t) };
  }
  // Never let a location, a spoken yes or a stale submit button validate an ASR guess.
  if (current.step === 'voiceCheck' && current.lookup && danger) delete current.lookup;
  if (current.step === 'voiceCheck' && !current.lookup && !voice) {
    const v=voiceChecks[language];
    if (message===(current.emergency?v.danger:v.accept)) {
      const next=advance(current);
      const reply=prompt(next,t);
      if(next.emergency) reply.text=t.emergency+'\n\n'+(next.step==='location'?t.emergencyLocation:reply.text);
      return {state:next,reply};
    }
    if (/^(?:wrong|incorrect|no|गलत|नहीं|غلط|نہیں)$/iu.test(normalized)) {
      return {state:{language,step:'description',restricted:current.restricted,flagged:current.flagged},reply:{text:t.description,choices:[t.cancel]}};
    }
    const next=danger?{...current,emergency:true,flagged:true}:current;
    return {state:next,reply:checkVoice(next,t)};
  }
  if (voice && !current.lookup && (!current.step || ['description','voiceCheck'].includes(current.step))) {
    if(command==='confirm'||acknowledgement.test(normalized))return {state:current,reply:prompt(current,t)};
    const next={language,step:'voiceCheck',description:message,restricted:current.restricted,flagged:current.flagged,emergency:danger||!!current.flagged};
    return {state:next,reply:checkVoice(next,t)};
  }
  if (danger || (current.flagged && !current.description && !command)) {
    if (current.description) {
      const next=advance({...current,impact:[current.impact,message].filter(Boolean).join('\n'),emergency:true});
      const reply=prompt(next,t);
      return {state:next,reply:{...reply,text:t.emergency+'\n\n'+reply.text}};
    }
    const next = { language: current.language, restricted:current.restricted, step: 'location', description: message, emergency: true };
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
  return {state:next,reply};
}
