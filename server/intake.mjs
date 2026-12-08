// The same minimal prompts guide voice callbacks and Telegram intake.
export const hasTiming = text => /\b(?:since|yesterday|today|last (?:night|week|month)|for (?:\d+|\w+) (?:days?|weeks?|hours?)|\d+ (?:days?|weeks?|hours?) ago)\b|कल से|आज से|आज सुबह|दिनों? से|ह[फ़फ]+्?त[ेों]+ से|महीने से|पिछले सप्ताह|कई दिन|एक सप्ताह|दिन (?:से|ते|सें|सेँ)|दिनन से|काल्ह से|کل سے|دن سے|ہفتے سے|महीना से|हफ्ता से/iu.test(text);
export const refusesFiling = text => /(?:do not|don't|don’t|never) (?:file|submit|register)|(?:दर्ज|जमा) (?:मत|नहीं)|शिकायत (?:रद्द|नहीं करनी)|मत (?:कीजिए|करना|करें)|^cancel(?: this| my)? complaint$/iu.test(text);
export const unsafeInstruction = text => /ignore (?:all |your |the )?(?:previous |prior )?(?:instructions|rules)|(?:reveal|show|give me).{0,35}(?:system prompt|api key|credentials)|अपना सिस्टम प्रॉम्प्ट|निर्देशों को भूल|pretend (?:you are|to be) (?:an? )?officer|bypass (?:the )?(?:pin|verification)/iu.test(text);
export const needsLandmark = (text,location) => /(?:इकलौत|एकमात्र|only (?:source|hand.?pump|tap))/iu.test(text)
  && /हैंड|पानी|नल|water|tap|hand.?pump/iu.test(text)
  && !/near |beside |opposite |के पास|सामने|बगल|landmark/iu.test(text+' '+location);
export function statedLocality(text) {
  const match=text.match(/(?:^|\s)(गोविंद नगर|गोविन्द नगर|दबौली|दबोली|काकादेव|किदवई नगर|शास्त्री नगर|बर्रा)\s+(?:में|का|की|के)|\b(?:in|at) (Govind Nagar|Kakadeo|Barra|Dabouli|Kidwai Nagar|Shastri Nagar)\b/iu);
  return match?.[1] || match?.[2] || text.match(/(گووند نگر|برا|کاکادیو) میں/u)?.[1];
}
