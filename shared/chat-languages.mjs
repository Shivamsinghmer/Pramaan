export const voiceGreeting = 'नमस्ते, मैं प्रमाण हूँ, कानपुर नगर का शिकायत सहायक। आप किस भाषा या बोली में बात करना चाहेंगे?';
export const serviceQuestion = code => ({
  en:'Would you like to register a new complaint or check an existing one?',
  ur:'نئی شکایت درج کرنا چاہتے ہیں یا پہلے سے درج شکایت کی صورت حال جاننا چاہتے ہیں؟',
  awa:'नई शिकायत लिखावै का है या पुरानी शिकायत का हाल जानै का है?',
  bho:'नई शिकायत दर्ज करावे के बा कि पहिले वाली के हाल जाने के बा?',
  bra:'नई शिकायत लिखवानी है या पुरानी शिकायत कौ हाल जाननौ है?',
  bns:'नई शिकायत करनै है या पुरानी शिकायत को हाल जाननै है?',
  bjj:'नई शिकायत लिखाउनी है कि पुरानी शिकायत को हाल जाननो है?',
})[code] || 'नई शिकायत दर्ज करनी है या पहले की शिकायत की स्थिति जाननी है?';

export const languages = [
  ['hi','हिंदी','Hindi'], ['awa','अवधी','Awadhi'], ['bho','भोजपुरी','Bhojpuri'],
  ['bra','ब्रजभाषा','Braj'], ['bns','बुंदेली','Bundeli'], ['bjj','कन्नौजी','Kannauji'],
  ['ur','اردو','Urdu'], ['en','English','English'],
];
export const validLanguage = code => languages.some(([key])=>key===code);
export const uiLanguage = code => !code||code==='en'?'en':code==='ur'?'ur':'hi';
export const speechLocale = code => ({hi:'hi-IN',ur:'ur-IN',en:'en-IN'})[uiLanguage(code)];

const controls={
  en:{title:'Complaint chat',welcome:'How can I help?',reply:'Type your reply…',thinking:'Pramaan is responding…',
    report:'Register a complaint',track:'Track a complaint',help:'What can I report?',newChat:'New chat',
    prompt:'Describe your issue or ask for an update…',attach:'Attach photo',replace:'Replace photo',remove:'Remove',
    scan:'Checking photo quality and visible text…',scanned:'Photo scanned and attached',limit:'One JPEG, PNG or WebP up to 2 MB. Avoid faces and private details.',
    submit:'Submit complaint',edit:'Edit complaint',cancel:'Cancel',send:'Send message',call:'Talk to assistant',mic:'Hold to speak',listening:'Listening… Release to stop',finishing:'Finishing…',micUnavailable:'Voice input is unavailable here. You can type instead.',micError:'Check microphone access and try again, or type your message.'},
  hi:{title:'शिकायत पर बातचीत',welcome:'मैं कैसे मदद करूँ?',reply:'अपना जवाब लिखें…',thinking:'प्रमाण जवाब दे रहा है…',
    report:'शिकायत दर्ज करें',track:'शिकायत की स्थिति',help:'क्या बता सकते हैं?',newChat:'नई बातचीत',
    prompt:'अपनी समस्या बताइए या शिकायत की स्थिति पूछिए…',attach:'फ़ोटो जोड़ें',replace:'फ़ोटो बदलें',remove:'हटाएँ',
    scan:'फ़ोटो और उसमें लिखे शब्दों की जाँच हो रही है…',scanned:'जाँची हुई फ़ोटो जुड़ गई',limit:'एक JPEG, PNG या WebP फ़ोटो, 2 MB तक। चेहरे या निजी जानकारी न दिखाएँ।',
    submit:'शिकायत दर्ज करें',edit:'सुधारें',cancel:'रद्द करें',send:'संदेश भेजें',call:'सहायक से बात करें',mic:'दबाकर बोलें',listening:'सुन रहे हैं… रोकने के लिए छोड़ें',finishing:'लिख रहे हैं…',micUnavailable:'यहाँ बोलकर लिखने की सुविधा नहीं है। टाइप करें।',micError:'माइक की अनुमति जाँचें और दोबारा बोलें या टाइप करें।'},
  ur:{title:'شکایت پر گفتگو',welcome:'میں کیسے مدد کروں؟',reply:'اپنا جواب لکھیں…',thinking:'پرمان جواب دے رہا ہے…',
    report:'شکایت درج کریں',track:'شکایت کی صورت حال',help:'کیا بتا سکتے ہیں؟',newChat:'نئی گفتگو',
    prompt:'مسئلہ بتائیں یا شکایت کی صورت حال پوچھیں…',attach:'تصویر لگائیں',replace:'تصویر بدلیں',remove:'ہٹائیں',
    scan:'تصویر کی جانچ ہو رہی ہے…',scanned:'تصویر کی جانچ مکمل ہوئی',limit:'ایک JPEG، PNG یا WebP تصویر، 2 MB تک۔ چہرے اور ذاتی معلومات نہ دکھائیں۔',
    submit:'شکایت درج کریں',edit:'ترمیم کریں',cancel:'منسوخ کریں',send:'پیغام بھیجیں',call:'معاون سے بات کریں',mic:'دبا کر بولیں',listening:'سن رہے ہیں… روکنے کے لیے چھوڑیں',finishing:'لکھ رہے ہیں…',micUnavailable:'یہاں آواز کی سہولت دستیاب نہیں۔ ٹائپ کریں۔',micError:'مائیک کی اجازت چیک کریں اور دوبارہ کوشش کریں۔'},
};
export const chatControls=code=>controls[uiLanguage(code)];

// Keep the exact resident text. Only the prompts and controls are localized.
const regional={
  awa:['का दिक्कत भइ है? अपने बोली मा बतावा।','ई कहाँ भवा? मोहल्ला या गाँव क नाव बतावा।','लगे मा कउन गली, चौराहा या सार्वजनिक जगह अहै?','ई दिक्कत कब से अहै?','का ई बात सही अहै?'],
  bho:['का दिक्कत भइल बा? अपना बोली में बताईं।','ई कहाँ भइल बा? मोहल्ला भा गाँव के नाँव बताईं।','लगे में कवन गली, चौराहा भा सार्वजनिक जगह बा?','ई दिक्कत कब से बा?','का ई बात सही बा?'],
  bra:['का परेशानी भई है? अपनी बोली में बताइयो।','ई कहाँ भयौ? मोहल्ला या गाँव कौ नाम बताइयो।','पास में कौन सी गली, चौराहौ या सार्वजनिक जगह है?','ई परेशानी कब तें है?','का ये बात सही है?'],
  bns:['का दिक्कत भई है? अपनी बोली में बताओ।','जे कहाँ भओ? मोहल्ला या गाँव को नाँव बताओ।','लगे में कौन सी गली, चौराहो या सार्वजनिक जगह है?','जे दिक्कत कब से है?','का जे बात सही है?'],
  bjj:['का दिक्कत भई है? अपनी बोली मा बताओ।','ई कहाँ भओ? मोहल्ला या गाँव को नाव बताओ।','पास मा कौन सी गली, चौराहा या सार्वजनिक जगह है?','ई दिक्कत कब ते है?','का ई बात सही है?'],
};
export function localQuestion(code,step) {
  return regional[code]?.[['description','location','site','timing','review'].indexOf(step)];
}
