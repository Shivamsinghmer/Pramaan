import test from 'node:test';
import assert from 'node:assert/strict';
import { localClassification, signals, triage } from '../server/triage.mjs';

test('a service request outweighs incidental landmarks in noisy speech', () => {
  for (const [input, category] of [
    ['नाली के पास के दफ्तर में बिजली का बिल ठीक करवाना है।', 'power'],
    ['بجلی کا بل درست نہیں ہے، دفتر نالی کے پاس ہے۔', 'power'],
    ['नल के पास की दुकान वाला राशन कार्ड नहीं मानता।', 'ration'],
    ['पीने के पानी की टंकी में बाहर से कूड़ा गिरता है।', 'water'],
    ['बिजली घर के पास सड़क की मरम्मत आधी रह गई।', 'roads'],
    ['बाजार की सड़क पर बने शौचालय का ताला नहीं खुलता।', 'sanitation'],
    ['आँगनवाड़ी में बच्चों के लिए शौचालय की सीट टूटी है।', 'anganwadi'],
    ['बर्रा के घरन कौ कूड़ौ अबहूँ परौ है।', 'sanitation'],
  ]) assert.equal(localClassification(input), category, input);
});

test('unrelated services, competing requests and isolated substrings do not select a department', () => {
  for (const input of [
    'सिंचाई का पानी आखिरी छोर तक कब पहुंचेगा?',
    'नाली के पास वाले कार्यालय में जन्म प्रमाण पत्र अटका है।',
    'राशन कार्ड और बिजली का बिल दोनों गलत हैं।',
    'पानी, ट्रांसफार्मर, कोटेदार, सड़क, नाली, आंगनवाड़ी।',
    'Please check my registration.',
    'The library cannot find the tape.',
    'The street by the bus fare office has no drinking fountain.',
  ]) assert.equal(localClassification(input), null, input);
});

test('protect likely phonetic bribe demands without treating ordinary entry as bribery', async () => {
  for (const input of [
    'कनेक्शन काट दिया और घुस मांगने लगे।',
    'बिजली विभाग का कर्मचारी गुसमांगता है।',
    'लेखपाल घुसमान रहा है।',
    'پانی کے لیے رشوت مانگی ہے۔',
  ]) {
    const result = await triage({description:input,locationText:'Barra'});
    assert.equal(result.sensitive, true, input);
    assert.equal(result.summary,'Service complaint with a restricted allegation');
  }
  for (const input of [
    'खेत में जानवर घुस गए हैं।',
    'कर्मचारी कमरे में घुस गया और मीटर बदल दिया।',
    'आँगनवाड़ी में नाली का पानी घुसने लगा है।',
    'मेरे पैसे अब तक नहीं मिले।',
  ]) assert.equal(signals(input).sensitive,false,input);
});

test('automatic speech routing accepts mixed scripts and common Roman Hindi spellings',()=>{
  for (const [input,category] of [
    ['Sarkari nal se pani tapak raha hai','water'],
    ['Kote dar ne rashan card rakh liya','ration'],
    ['Gaon ki sadak pe gaddha hai','roads'],
    ['Sarkari shauchalay ka gate band hai','sanitation'],
    ['Anganbari mein bachchon ka khana band hai','anganwadi'],
    ['आंगणबाड़ी की छत से बारिश का पानी टपकता है।','anganwadi'],
    ['कई घरों में गंदा पानी भर गया।','sanitation'],
    ['प्राथमिक स्कूल की बगल में रशन कार्ड की दुकान बंद है।','ration'],
    ['Please update the Russian language on this card',null],
    ['Pull the application from the old file',null],
    ['Koi billi baithi hai',null],
  ]) assert.equal(localClassification(input),category,input);
  assert.equal(signals('Karmachari ne ghus maangi thi').sensitive,true);
  assert.equal(signals('Karmachari ghar mein ghus gaya').sensitive,false);
  assert.equal(signals('Kal school khul raha hai').priority,'time-sensitive');
  assert.equal(signals('कई घरों में गंदा पानी भर गया।').priority,'urgent');
});
