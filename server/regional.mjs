// Normalize spelling for matching only. Keep the original description on the complaint.
export function matchText(value) {
  return value.normalize('NFKC').replace(/[\u064B-\u065F\u0670\u200C\u200D]/gu,'')
    .replace(/ك/g,'ک').replace(/ي/g,'ی').replace(/\s+/gu,' ');
}

export const childCentre = /anganwadi|anganbadi|आ[ंँ]?गन\s*[वब]ाड|آنگن\s*واڑی/iu;
export const drainage = /(?:drain|sewage|sewer|नाली|सीवर|नाला|نالی|سیور)/iu;
export const irrigation = /(?:नहर|सिंचाई|सिँचाई|آبپاشی|نہر|irrigation).{0,80}(?:खेत|फसल|کھیت|فصل|field|crop)|(?:खेत|کھیت|field).{0,60}(?:नहर|सिंचाई|نہر|irrigation)/iu;

const person = /आदमी|मनई|व्यक्ति|महिला|बच्च|बालक|लरिका|लइका|लल्ला|मोड़ा|लरका|मरीज|लोग|بچہ|بچے|آدمی|شخص|مریض|خاتون/iu;
const trapped = /फ[ँं]स|پھنس/u;
const negation = /नहीं|नाहीं|नइखे|नायँ?|नइँ|नईं|नाईं|नइय[ाँ]|नहि|نہیں/u;
const soleSource = /(?:इकलौत\S*|एकमात्र|अकेल\S*|एकै|एक-एक गो|एके(?: गो)?|एक ही|एकई|एकुइ|واحد)\s+(?:सार्वजनिक\s+)?(?:पानी|स्रोत|पेयजल|नल|हैंड|हैण्ड|चापाकल|कुआँ|प[ंम]प|پانی|ہینڈ|نل|پمپ)/u;
const water = /पानी|पेयजल|नल|हैंडपं|चापाकल|پانی|ہینڈ پمپ|نل/u;
const outage = /बंद|गुल|बिना|कटौती|बुझ|बन्द|ठप|بغیر|بند/u;
// An exposed sewer opening is a fall hazard in its own right. This does
// not imply a person has fallen in. A blocked drain alone is different.
function exposedOpening(clause) {
  const open=/(?:खुल[ाे]|खुलल)\s+(?:सीवर|मैनहोल)(?!\s*(?:लाइन|पाइप))|(?:सीवर|मैनहोल)(?: का ढक्कन)?\s+खुला(?: हुआ)?\s+(?:है|पड़ा|बा)|کھل[اے] (?:مین ہول|سیور)|\b(?:open|uncovered) manhole\b/iu;
  if (!open.test(clause)) return false;
  return !/(?:ढक दिया|ढक गया|ढका हुआ|बंद कर दिया|ढक्कन लग गया|ढक्कन लगा दिया|बैरिकेड लग गए)|खुला नहीं|खुला था|(?:सीवर|मैनहोल) नहीं|ڈھکن لگ گیا|اب بند|(?:is|already|was|now|has been) (?:closed|covered|secured)|\bno (?:open|uncovered) manhole\b/iu.test(clause);
}

export function regionalSignals(text) {
  // Negation belongs to its clause. A denial of injury does not cancel a separate active hazard.
  const clauses=text.split(/[।.!?؟،؛,;۔]|लेकिन|مگر|परंतु/u);
  const danger=clauses.some(clause=>{
    if (exposedOpening(clause)) return true;
    const positive=clause
      .replace(/(?:करंट|करन्ट|کرنٹ)\s+(?:ही नहीं|ہی نہیں)/gu,'')
      .replace(/(?:करंट|करन्ट|کرنٹ|झटका)\s*(?:नहीं|नाहीं|नइखे|नायँ?|नइँ|नईं|नाईं|नहि|نہیں)(?=\s|$)/gu,'')
      .replace(/(?:आगि?|آگ)\s+(?:नहीं|नाहीं|नइखे|نہیں)\s*(?:ल[ाग]|لگ)\S*/gu,'')
      .replace(/(?:करंट|करन्ट|झटका|आगि?)\s+ला?ग\S*\s+(?:ही )?(?:नहीं|नाहीं|नइखे|नायँ?|नाईं)(?=\s+(?:है|था|रह|बा)|$)|(?:کرنٹ|آگ)\s+لگ\S*\s+(?:ہی )?نہیں(?=\s+(?:ہے|تھا|رہ)|$)/gu,'');
    if (/करंट|करन्ट|کرنٹ|झटका|चिंगारी|आगि? ला?ग|آگ لگ|तार गिरा है/u.test(positive)) return true;
    if (/(?:छत|पुलिया|इमारत|मकान)\s+(?:ढह|गिर)\s*(?:गई|गया|गयी)|(?:چھت|عمارت) گر گئی/u.test(positive)) return true;
    return (person.test(positive)||/लड़का|लड़की|लैका|मलब|हादस|حادث|ملبے|بچا/u.test(positive)) && (trapped.test(positive)||/प[ंँ]स[ाीेोल]/u.test(positive)) &&
      !/(?:नहीं|नाहीं|नइखे|नाय|नइँ|नईं|नाईं|नहि)\s*फ[ँं]स|फ[ँं]स\S*\s+(?:नहीं|नाहीं|नइखे|नाय|नइँ|नईं|नाईं|नहि)|نہیں پھنس|پھنس\S*\s+نہیں/u.test(positive);
  });
  const urgent =
    soleSource.test(text) ||
    (/पानी.{0,18}पाइप.{0,14}जोर से.{0,12}निकल/u.test(text) && !/नहीं|नाहीं/u.test(text)) ||
    (/राशन.{0,25}घर.{0,18}खा.{0,18}कुछो? (?:नाही|नाई|नहीं|नइखे)/u.test(text)) ||
    // A sole working source can be described separately from the outage.
    (/(?:इकलौत\S*|एकमात्र).{0,16}पंप/u.test(text) && /पानी.{0,15}नहीं (?:आ|निकल)/u.test(text)) ||
    (water.test(text) && /बदबू|दुर्गंध|बास आव|बासा रही|महक आव|भूर|भुअर|بدبو|بھورا/u.test(text) && !/बदबू नहीं|بدبو نہیں/u.test(text)) ||
    (water.test(text) && /(?:पाइप(?:\s*लाइन)?|पाईप|پائپ(?:\s*لائن)?)\s*(?:फा?ट|پھٹ)/u.test(text) && !/(?:फा?ट\S*\s+नहीं|پھٹ\S*\s+نہیں)/u.test(text)) ||
    (/(?:पूर[ेाौ]|सगरे|सारे|پورے)\s*(?:गा[ँं]व|मोहल्ल|(?:\S+\s+)?नगर|शहर|ग्राम|گاؤں|شہر)/u.test(text) && /बिजली|بجلی/u.test(text) && (outage.test(text)||negation.test(text))) ||
    (drainage.test(text) && /घर.{0,30}भर|گھر.{0,30}بھر/u.test(text)) ||
    (/(?:अस्पताल|اسپتال)/u.test(text) && /एम्बुलेंस|एंबुलेंस|ایمبولینس/u.test(text) && /कट|धुल|बंद|کٹ|بند/u.test(text)) ||
    (/(?:राशन|راشن)/u.test(text) && /घर.{0,20}खा.{0,24}(?:बच|बाँच)|گھر.{0,20}کھا.{0,25}بچا/u.test(text) && /नहीं|नाहीं|नइखे|नाय|नईं|नाईं|نہیں/u.test(text)) ||
    (childCentre.test(text) && /खा[नइ]|کھان/u.test(text) && /बीमार|उल्टी|بیمار/u.test(text));
  const deadline=/(?:आख़?[िी]?री|अंतिम)\s*(?:दिन|तारीख)|(?:आज|कल|काल(?:्ह)?ि?|कल्हि|बिहान)\s+(?:ही\s+)?(?:स्कूल|विद्यालय|दफ्तर|केंद्र|केन्द्र)\s+खुल|آخری (?:دن|تاریخ)|(?:کل|کال).{0,15}کھل/u.test(text);
  return {danger,urgent,deadline};
}
