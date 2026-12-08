import test from 'node:test';
import assert from 'node:assert/strict';
import { signals } from '../server/triage.mjs';

test('exposed sewer openings get safety guidance even if no injury is reported', () => {
  for (const text of [
    'बाजार में पैदल रास्ते पर मैनहोल खुला पड़ा है।',
    'बच्चों का रास्ता खुले सीवर के पास से जाता है।',
    'There is an uncovered manhole on the pavement outside the station.',
    'دکان کے باہر کھلا مین ہول ہے۔',
  ]) assert.equal(signals(text).priority, 'emergency', text);
  for (const text of [
    'पानी की टंकी का ढक्कन खुला है।', 'सीवर लाइन की सफाई कराइए।',
    'खुले सीवर को अब ढक दिया गया है।', 'मैनहोल खुला नहीं है।',
    'The open manhole has been secured.', 'No open manhole here.',
    'There is a blocked drain near the school.',
  ]) assert.notEqual(signals(text).priority, 'emergency', text);
});

test('electrical and fire denials stay local to the statement containing them', () => {
  for (const text of [
    'लोहे की रेलिंग पर करंट लग नहीं रहा है।', 'अभी आग लगी नहीं है।',
    'بجلی کے تار سے کرنٹ نہیں لگا۔', 'बिजली के तार पर करंट नाईं लगत।',
  ]) assert.notEqual(signals(text).priority, 'emergency', text);
  for (const text of [
    'करंट नहीं लग रहा लेकिन आग लग गई है।',
    'खंभे में करंट लग रहा है, नंबर भी मिट गया।',
    'کرنٹ نہیں لگا۔ آگ لگی ہوئی ہے۔',
    'आग लगी नहीं बुझ रही है।',
  ]) assert.equal(signals(text).priority, 'emergency', text);
});

test('service urgency recognizes supply loss and deadlines without treating all maintenance as urgent', () => {
  for (const text of [
    'बस्ती में एक ही नल है और अब उससे पानी नहीं आ रहा।',
    'पूरे शहर की बिजली गुल है।', 'पानी की पाइपलाइन फट गई है।',
    'پانی کی پائپ لائن پھٹ گئی ہے۔',
  ]) assert.equal(signals(text).priority, 'urgent', text);
  for (const text of [
    'कॉलोनी में एक ही मीटर की रीडिंग गलत है।', 'पानी का पाइप फटा नहीं है।',
    'नगर में बिजली के खंभे की पुताई बाकी है।', 'पिछले साल से बिल जमा नहीं हुआ।',
  ]) assert.equal(signals(text).priority, 'routine', text);
  for (const text of ['आवेदन की आखरी तारीख पास है।', 'आज ही विद्यालय खुल रहा है।'])
    assert.equal(signals(text).priority, 'time-sensitive', text);
});

test('Romanized hazards require evidence and handle negation and pauses',()=>{
  for(const text of [
    'Bijli ka taar toot gaya, abhi karant hai',
    'Transformer mein aag lagi hai',
    'Khule sewer mein ladka phansa hai, bahar nahi nikal pa raha',
    'Bijli ke khambe mein karent lag raha hai',
    'Karant nahi hai lekin transformer mein aag lagi hai',
    'हादसे में एक व्यक्ति गाड़ी में घायल है।',
    'स्कूल की छत धहि गई।',
  ]) assert.equal(signals(text).priority,'emergency',text);
  for(const text of [
    'The current electricity bill has a late charge',
    'Bijli ke khambe par current nahi lag raha',
    'Bijli ka taar nahi gira hai',
    'Aag nahi lagi hai',
    'Khula manhole ab band hai',
    'The current address on the power bill is wrong',
    'हादसे में कोई भी घायल नहीं है।',
    'पिछले साल हादसे में एक व्यक्ति गाड़ी में घायल था।',
  ]) assert.notEqual(signals(text).priority,'emergency',text);
});
