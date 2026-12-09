import {regionalMessage} from './regional-messages.mjs';
import {localQuestion,uiLanguage} from '../shared/chat-languages.mjs';
import { localClassification } from './triage.mjs';
import { hasTiming, statedLocality } from './intake.mjs';

const questions = {
  location: ['Where did this happen? Enter the locality or village, for example Govind Nagar.', 'यह कहाँ हुआ? मोहल्ला या गाँव बताइए, जैसे गोविंद नगर।','یہ کہاں ہوا؟ محلے یا گاؤں کا نام بتائیں۔'],
  site: ['Which public landmark, lane or crossing is closest? Please leave out private addresses.', 'पास में कौन सा सार्वजनिक निशान, गली या चौराहा है? निजी पता न दें।','قریب کون سی گلی، چوراہا یا عوامی جگہ ہے؟ گھر کا پتہ نہ دیں۔'],
  timing: ['When did this happen or start? An estimate is fine.', 'यह कब हुआ या कब से हो रहा है? अंदाज़ा भी ठीक है।','یہ کب سے ہو رہا ہے؟ اندازہ بھی ٹھیک ہے۔'],
  water: ['How are people getting drinking water while this is happening?', 'अभी लोग पीने के पानी का इंतज़ाम कैसे कर रहे हैं?', 'لوگ ابھی پینے کے پانی کا انتظام کیسے کر رہے ہیں؟'],
  power: ['How far does the electricity problem extend, for example one building or the whole lane?', 'बिजली की दिक्कत कितने हिस्से में है, जैसे एक इमारत या पूरी गली?', 'بجلی کا مسئلہ ایک عمارت میں ہے یا پوری گلی میں؟'],
  roads: ['Who is having trouble getting through this stretch of road?', 'इस रास्ते से निकलने में किन लोगों को दिक्कत हो रही है?', 'اس راستے سے گزرنے میں کن لوگوں کو مشکل ہو رہی ہے؟'],
  sanitation: ['Where is the waste or dirty water spreading, and who is affected?', 'कचरा या गंदा पानी कहाँ तक फैल रहा है और किसे दिक्कत हो रही है?', 'کچرا یا گندا پانی کہاں تک پھیل رہا ہے اور کون متاثر ہے؟'],
  ration: ['Which ration items or monthly entitlement were affected? No card number is needed.', 'किस महीने के राशन या किस सामान में दिक्कत हुई? कार्ड नंबर न दें।','کس مہینے کے راشن یا کس چیز میں مسئلہ ہوا؟ کارڈ نمبر نہ دیں۔'],
  anganwadi: ['Which Anganwadi service did families miss? Please leave out children’s names.', 'परिवारों को आँगनवाड़ी की कौन सी सेवा नहीं मिली? बच्चों के नाम न दें।','خاندانوں کو آنگن واڑی کی کون سی خدمت نہیں ملی؟ بچوں کے نام نہ دیں۔'],
  general: ['What has this prevented people from doing?', 'इससे लोगों का कौन सा काम रुक रहा है?', 'اس سے لوگوں کا کون سا کام رک رہا ہے؟'],
};
const lang = state => state.language==='ur' ? 2 : uiLanguage(state.language)==='hi' ? 1 : 0;
export const languageOf = text => /\p{Script=Arabic}/u.test(text)?'ur':/\p{Script=Devanagari}/u.test(text)?'hi':'en';
export const optional = step => ['site','timing','impact'].includes(step);
export const skipLabel = state => ['Not sure','पता नहीं','معلوم نہیں'][lang(state)];
const skip = /^(?:not sure|no|none|unknown|skip|i don['’]?t know|नहीं|पता नहीं|नहीं पता|निशान नहीं|मालूम नहीं|पता नाहीं|पता नइखे|معلوم نہیں|پتہ نہیں|نہیں)$/iu;
const vague = /^(?:here|there|my (?:area|village|locality)|kanpur(?: nagar)?|up|uttar pradesh|यहाँ|यहां|वहीं|हमारे (?:यहाँ|यहां|मोहल्ले में|गाँव में)|कानपुर(?: नगर)?|کانپور|یہاں)$/iu;
const landmark = /\b(?:near|beside|opposite|behind|next to|outside|lane \d+|ward \d+)\b|के (?:पास|सामने|बगल|पीछे|बाहर)|गली (?:नं|[0-9०-९])|के लगे|کے (?:پاس|سامنے|قریب)/iu;
const impact = /(?:\b(?:\d+|many|several|all) (?:families|homes|houses|households)|whole (?:lane|village|locality)|buy(?:ing)? water|walk.{0,18}(?:km|kilomet)|no alternative|(?:पूरे|पूरी|सारे|सभी) (?:गाँव|गांव|मोहल्ले|गली|घर)|[0-9०-९]+ (?:परिवार|घर)|किलोमीटर|पानी खरीद|पानी ख़रीद|پورے محلے|پانی خرید)/iu;
export function question(state) {
  const key=state.step==='impact' ? localClassification(state.description)||'general' : state.step;
  return localQuestion(state.language,state.step)||regionalMessage(state.language,key)||questions[key][lang(state)];
}
export function advance(state) {
  const text=[state.description,state.locationText,state.site,state.when,state.impact].filter(Boolean).join(' ');
  const step=!state.locationText?'location':state.emergency?'review':
    state.site==null&&!landmark.test(text)?'site':
    state.when==null&&!hasTiming(text)&&!/(?:हफ़?्त[ाे]|दिन|महीन[ाे]) भर से|ہفتے بھر سے/u.test(text)?'timing':
    state.impact==null&&!impact.test(text)?'impact':'review';
  return {...state,step};
}
export function interview(state,message) {
  if (!state.description) {
    return advance({...state,language:state.language||languageOf(message),description:message,locationText:statedLocality(message)});
  }
  const value=message.trim().replace(/[.!?।۔]+$/u,'').trim();
  if (!value || /^(?:ok|yes|submit|confirm|हाँ|हां|जी|ठीक है|ہاں)$/iu.test(value) ||
    [state.description,state.locationText,state.site,state.when].some(v=>v && v.replace(/[.!?।۔]+$/u,'').trim().toLowerCase()===value.toLowerCase())) return state;
  if (state.step==='location' && (skip.test(value)||vague.test(value))) return state;
  const key={location:'locationText',timing:'when',site:'site',impact:'impact'}[state.step];
  if (!key) return state;
  return advance({...state,[key]:skip.test(value)?'':value});
}
export function filingDetails(state) {
  return {when:state.when,language:state.language,emergency:state.emergency,sensitive:state.restricted,details:{
    ...(state.site && {site:state.site}),...(state.impact && {impact:state.impact}),
  }};
}
export function summary(state) {
  const labels=[['Report','Locality','Landmark','When','Impact'],['समस्या','जगह','पास का स्थान','समय','असर'],['مسئلہ','علاقہ','قریبی جگہ','وقت','اثر']][lang(state)];
  return [state.description,state.locationText,state.site,state.when,state.impact].map((v,i)=>v?labels[i]+'\n'+v:'').filter(Boolean).join('\n\n');
}

const fields = ['description','locationText','site','when','impact'];
const editLabels = [
  ['Issue','Locality','Landmark','When','Impact','Back to review'],
  ['समस्या','जगह','पास का स्थान','समय','असर','विवरण पर लौटें'],
  ['مسئلہ','علاقہ','قریبی جگہ','وقت','اثر','تفصیل پر واپس جائیں'],
];
const fieldNames = [
  /^(?:issue|problem|description|report|समस्या|विवरण|مسئلہ)$/iu,
  /^(?:location|locality|village|जगह|मोहल्ला|स्थान|علاقہ)$/iu,
  /^(?:landmark|site|पास का स्थान|निशान|पहचान|قریبی جگہ)$/iu,
  /^(?:when|timing|time|duration|समय|तारीख|अवधि|وقت)$/iu,
  /^(?:impact|effect|असर|प्रभाव|اثر)$/iu,
];
export function editPrompt(state) {
  const i=lang(state), labels=editLabels[i], index=fields.indexOf(state.editField);
  if (index<0) return {
    text:['Which detail would you like to change? The rest will stay the same.',
      'क्या बदलना है? समस्या (क्या हुआ), जगह, पास का स्थान, समय या असर चुनें। बाकी जानकारी वैसी ही रहेगी।',
      'کیا بدلنا ہے؟ باقی معلومات وہی رہیں گی۔'][i], choices:labels,
  };
  const current=state[state.editField];
  const ask=['Enter the corrected detail.','सही जानकारी लिखें।','درست معلومات لکھیں۔'][i];
  return {text:[labels[index],current,ask].filter(Boolean).join('\n'),choices:[labels[5]]};
}

// Editing is a transaction on a reviewed draft. Never run intake again or
// interpret an old confirmation button as replacement text.
export function editDraft(state, message, {begin=false, danger=false}={}) {
  if (state.step!=='review' && state.step!=='correct') return null;
  const i=lang(state);
  const next={...state,step:'correct'};
  if (danger) next.emergency=true;
  const review=()=>{delete next.editField;next.step='review';return {state:next}};
  const prompt=()=>({state:next,reply:editPrompt(next)});
  if (begin) {delete next.editField;return prompt();}
  const text=message.trim();
  if (state.step==='correct' && (text===editLabels[i][5] || /^(?:back|वापस)$/iu.test(text))) return review();
  const named=text.match(/^(?:(?:please\s+)?(?:edit|change|correct|update)\s+|(?:आपको\s+)?(?:सिर्फ़?\s+)?)?(पास का स्थान|قریبی جگہ|[\p{L}\p{M}]+)(?:\s*[:：=]\s*|\s+(?:to|is|में\s+(?:पूरा\s+)?(?:लिखना है|लिखें|लिखिए|जोड़ें)(?:\s+कि)?|की जगह)\s+)(.+)$/iu);
  const label=named?.[1]??text.replace(/^(?:edit|change|correct|update)\s+/iu,'').replace(/\s+(?:बदलें|सुधारें|बदलना है)[।.]?$/u,'');
  const index=fieldNames.findIndex(re=>re.test(label));
  if (index<0 && state.step!=='correct') return null;
  if (index>=0) {
    next.editField=fields[index];
    if (!named) return prompt();
  }
  const field=next.editField;
  const value=(index>=0 ? named[2] : text).trim();
  if (!field || !value || /^(?:\/?submit|confirm|yes|no|ok|हाँ|हां|जी|शिकायत दर्ज करें|ہاں|شکایت درج کریں)[.!?।]*$/iu.test(value)) return prompt();
  const limit={description:1500,locationText:200,site:200,when:160,impact:300}[field];
  if (value.length>limit || (['description','locationText'].includes(field) && (vague.test(value)||skip.test(value)))) {
    const reply=editPrompt(next);
    reply.text=[['Please give a specific answer within ',limit,' characters.'].join(''),'कृपया '+limit+' अक्षरों के अंदर स्पष्ट जानकारी दें।','براہ کرم '+limit+' حروف میں واضح جواب دیں۔'][i]+'\n'+reply.text;
    return {state:next,reply};
  }
  next[field]=value;
  if (field==='locationText') delete next.placeId;
  return review();
}
