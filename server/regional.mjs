// Normalize spelling for matching only. Keep the original description on the complaint.
export function matchText(value) {
  return value.normalize('NFKC').replace(/[\u064B-\u065F\u0670\u200C\u200D]/gu,'')
    .replace(/ك/g,'ک').replace(/ي/g,'ی').replace(/\s+/gu,' ');
}

export const childCentre = /anganwadi|anganbadi|(?:आ|अ)[ंँ]?ग(?:[णन]\s*[वब]?|[वब])ाड|अंगणवा\s*री|अंगणवा कार्यकर्ता|آنگن\s*واڑی/iu;
export const drainage = /(?:drain|sewage|sewer|नाली|सीवर|नाला|نالی|سیور)/iu;
export const irrigation = /(?:नहर|सिंचाई|सिँचाई|آبپاشی|نہر|irrigation).{0,80}(?:खेत|फसल|کھیت|فصل|field|crop)|(?:खेत|کھیت|field).{0,60}(?:नहर|सिंचाई|نہر|irrigation)/iu;

const person = /आदमी|मनई|व्यक्ति|महिला|बच्च|बालक|लरिका|लइका|लल्ला|मोड़ा|लरका|मरीज|लोग|بچہ|بچے|آدمی|شخص|مریض|خاتون/iu;
const trapped = /फ[ँं]स|پھنس/u;
const negation = /नहीं|नाहीं|नइखे|नायँ?|नइँ|नईं|नाईं|नइय[ाँ]|नहि|نہیں/u;
const soleSource = /(?<![\p{L}\p{M}])(?:एक एको|इकलौत\S*|एकमात्र|अकेल\S*|एकै|एक-एक गो|एके(?: गो)?|एक ही|एकई|एकुइ|واحد)\s+(?:सार्वजनिक\s+)?(?:पानी|स्रोत|पेयजल|नल|हैंड|हैण्ड|चापाकल|कुआँ|प[ंम]प|پانی|ہینڈ|نل|پمپ)/u;
const water = /पानी|पेयजल|नल|हैंडपं|चापाकल|پانی|ہینڈ پمپ|نل/u;
const outage = /बंद|गुल|बिना|कटौती|बुझ|बन्द|ठप|بغیر|بند/u;
// An exposed sewer opening is a fall hazard in its own right. This does
// not imply a person has fallen in. A blocked drain alone is different.
function exposedOpening(clause) {
  const open=/(?:खुल[ाे]|खुलल)\s+(?:सीवर|मैनहोल)(?!\s*(?:लाइन|पाइप))|(?:सीवर|मैनहोल)(?: का ढक्कन)?\s+खुला(?: हुआ)?\s+(?:है|पड़ा|बा)|کھل[اے] (?:مین ہول|سیور)|\b(?:open|uncovered) manhole\b/iu;
  if (!open.test(clause)) return false;
  return !/(?:ढक दिया|ढक गया|ढका हुआ|बंद कर दिया|ढक्कन लग गया|ढक्कन लगा दिया|बैरिकेड लग गए)|खुला नहीं|खुला था|(?:सीवर|मैनहोल) नहीं|ڈھکن لگ گیا|اب بند|(?:is|already|was|now|has been) (?:closed|covered|secured)|\bno (?:open|uncovered) manhole\b/iu.test(clause);
}

// Roman Hindi and code-switching appear when the speech provider chooses
// Latin script. Keep phonetic matches local to a clause and require context
// for ordinary English words such as "current".

// The centre name is often split at the consonant cluster. Only allow
// weaker pronunciations alongside a child, nutrition or service cue.
export function spokenCentre(text) {
  if (/\ban[gjd][ao]n\s*[wbmd]a[rd]i/iu.test(text)) return true;
  return /\ban[gjd]\s*[ao]n\s*(?:[bmwd]?[ao]ri|ari)/iu.test(text) &&
    /\b(?:bach\w*|balak\w*|la[rd]ik\w*|ladk\w*|laik\w*|garam|khana|poshan|tika|kant\w*|shauchalay|pani|tikakaran)\b/i.test(text);
}
const electricAsset = /\b(?:bijli|bijlee|bidli|bitli|transformer|khamb\w*|khamm\w*|wire|pole|cable|electric\w*)\b/i;
const brokenCable = /\b(?:ka|ke|ko|ki)?\s*ta{1,2}r\b.{0,16}\b(?:tu+\s*t|too+t|gir|latak)\w*/i;
const shock = /\b(?:karant|karent|curr?ent|karand)(?:e|a)?\b/i;
const fire = /\b(?:aa?g|agi)\s*la+g\w*/i;
const romanDenial = /\b(?:nah[iy]\w*|nhi|naike|naikhe|naay|nain|nai|no|not|isn't)\b/i;
const sewerOpening = /\b(?:kh?u+l[aei]|kh?ol[ae])\s*s(?:ee?|i)\s*(?:w[ae]r|v[ae]r|mur|mor)/i;
const stuck = /\b(?:ph|f|p)[au]n?s(?:a|i|e|o|l|t|g)\w*|\btrapped\b/i;
export function spokenSewer(text) {
  return sewerOpening.test(text) && /(?:pans|phans|fans|funst|nik[alr]|bachcha|ladka|larika|gir[ae]|dhakkan)/i.test(text);
}
function romanDanger(clause) {
  if (!/[a-z]/i.test(clause)) return false;
  const positive=clause
    .replace(/\bcurrent\s+(?:(?:electricity|bijli|power)\s+)?(?:bill|balance|meter|payment|address|status)\b/gi,'')
    .replace(/\b(?:current|karant|karent|aag|shock|taar)\s+(?:nahi\w*|naikhe|nai|nhi|nain)\b/gi,'');
  if ((spokenSewer(positive)||/\bkhul[ae] (?:sewer|manhole|seewar)\b/i.test(positive)) && !/\b(?:band|dhak|closed|covered|secured|nahi khula)\b/i.test(positive)) return true;
  // Inability to escape is supporting evidence, not denial of a hazard.
  if (romanDenial.test(positive.replace(/\b(?:nahi\w*|nhi|nai)\s+nikal\w*/gi,''))) return false;
  if (fire.test(positive) || (brokenCable.test(positive) && electricAsset.test(positive))) return true;
  if (electricAsset.test(positive) && shock.test(positive) && /\b(?:lag|shock|maar|daud|utar|khatra)/i.test(positive)) return true;
  return /\b(?:bachch?a|ladka|ladki|aadmi|insaan|larika|mahila|bacchi)\b/i.test(positive)
    && stuck.test(positive) && /(?:neeche|niche|malba|nikal|sewer|nali|naali|gaadi|chhat)/i.test(positive);
}

export function regionalSignals(text) {
  // Negation belongs to its clause. A denial of injury does not cancel a separate active hazard.
  const clauses=text.split(/[।.!?؟،؛,;۔]|लेकिन|مگر|परंतु|\blekin\b/iu);
  const danger=text.split(/[।.!?؟؛;۔]|लेकिन|مگر|परंतु|\blekin\b/iu).some(sentence=>{
    // A pause often separates the damaged asset and the consequence.
    if (brokenCable.test(sentence) && shock.test(sentence) && !romanDenial.test(sentence)) return true;
    return /हादस|दुर्घटना/u.test(sentence) && /घायल|ज़ख्मी/u.test(sentence) &&
      /एम्बुलेंस|एंबुलेंस|गाड़ी में घायल|मौके पर घायल/u.test(sentence) &&
      !/घायल नहीं|नहीं घायल|सुरक्षित|अस्पताल पहुँच|इलाज हो गया|घायल थ[ाेी]|पिछले (?:साल|महीने)/u.test(sentence);
  }) || clauses.some(clause=>{
    if (exposedOpening(clause) || romanDanger(clause)) return true;
    const positive=clause
      .replace(/(?:करंट|करन्ट|کرنٹ)\s+(?:ही नहीं|ہی نہیں)/gu,'')
      .replace(/(?:करंट|करन्ट|کرنٹ|झटका)\s*(?:नहीं|नाहीं|नइखे|नायँ?|नइँ|नईं|नाईं|नहि|نہیں)(?=\s|$)/gu,'')
      .replace(/(?:आगि?|آگ)\s+(?:नहीं|नाहीं|नइखे|نہیں)\s*(?:ल[ाग]|لگ)\S*/gu,'')
      .replace(/(?:करंट|करन्ट|झटका|आगि?)\s+ला?ग\S*\s+(?:ही )?(?:नहीं|नाहीं|नइखे|नायँ?|नाईं)(?=\s+(?:है|था|रह|बा)|$)|(?:کرنٹ|آگ)\s+لگ\S*\s+(?:ہی )?نہیں(?=\s+(?:ہے|تھا|رہ)|$)/gu,'');
    if (/करंट|करन्ट|کرنٹ|झटका|चिंगारी|आगि? ला?ग|آگ لگ|तार गिरा है/u.test(positive)) return true;
    if (/छत.{0,10}(?:धहि|ढहि|ढह)\s*ग[ईइ]/u.test(positive) && !/नहीं|नाहीं/u.test(positive)) return true;
    if (/(?:छत|पुलिया|इमारत|मकान)\s+(?:ढह|गिर)\s*(?:गई|गया|गयी)|(?:چھت|عمارت) گر گئی/u.test(positive)) return true;
    return (person.test(positive)||/लड़का|लड़की|लैका|लाइक[ान]|मलब|हादस|حادث|ملبے|بچا/u.test(positive)) && (trapped.test(positive)||/प[ंँ]स[ाीेोल]/u.test(positive)) &&
      !/(?:नहीं|नाहीं|नइखे|नाय|नइँ|नईं|नाईं|नहि)\s*फ[ँं]स|फ[ँं]स\S*\s+(?:नहीं|नाहीं|नइखे|नाय|नइँ|नईं|नाईं|नहि)|نہیں پھنس|پھنس\S*\s+نہیں/u.test(positive);
  });
  const urgent =
    soleSource.test(text) ||
    (/(?:घर|मकान)[^\n।]{0,24}ग[ंण]द[ाोे] पानी भर/u.test(text) && !/भर\S*\s+नहीं|नहीं भर/u.test(text)) ||
    /পানি.{0,16}পাইপ ফেটে/u.test(text) ||
    (/एक ही.{0,12}पंप/u.test(text) && /पानी/u.test(text)) ||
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
    ((childCentre.test(text)||spokenCentre(text)) && /खा[नइ]|کھان/u.test(text) && /बीमार|उल्टी|بیمار/u.test(text));
  const deadline=/\baa?kh[iy]r[iy] (?:din|tarikh)|\b(?:kal(?:hi)?|aaj)\s+(?:hi\s+)?school\s+khul|(?:आख़?[िी]?री|अंतिम)\s*(?:दिन|तारीख)|(?:आज|कल|काल(?:्ह)?ि?|कल्हि|बिहान)\s+(?:ही\s+)?(?:स्कूल|विद्यालय|दफ्तर|केंद्र|केन्द्र)\s+खुल|آخری (?:دن|تاریخ)|(?:کل|کال).{0,15}کھل/iu.test(text);
  return {danger,urgent,deadline};
}
