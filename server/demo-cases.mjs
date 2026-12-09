// Fictional examples. No resident identities, phone numbers or real reports.
// [area, original demo text, category override, language, resident wording, translation into the other script].
// The original wording also identifies previously seeded reports after transfers.
export const examples = {
  'ration-supply': ['ration', [
    ['Barra','The shop has opened only once this month. Shift workers missed the two-hour collection window.',null,'hi','इस महीने राशन की दुकान बस एक बार दो घंटे के लिए खुली। उस समय ड्यूटी पर रहने वाले लोग राशन नहीं ले पाए।'],
    ['Arya Nagar','The electronic scale resets during weighing. Several families were asked to take sealed bags without weighing them.',null,'awa','अनाज तौलत बखत मशीन बार-बार जीरो होइ जात है। कई घरन का बिना तौले बंद बोरी लै जाय का कहिन।','अनाज तौलते समय इलेक्ट्रॉनिक तराजू बार-बार शून्य पर आ जाता है। कई परिवारों को बिना तौले सीलबंद बोरियाँ लेने को कहा गया।'],
    ['Gujaini','The grain sacks stored along the damp wall smell musty. Please inspect the stock before the next distribution.',null,'bho','सीलन वाला देवाल से सटा के रखल अनाज के बोरा से बास आवत बा। अगिला बँटवारा से पहिले अनाज जाँच लीं।','सीलन वाली दीवार के पास रखी अनाज की बोरियों से बासी गंध आ रही है। अगले वितरण से पहले भंडार की जाँच कराएँ।'],
    ['Kakadeo','The receipt shows a full allocation but the shop issued only half and promised the balance next week.',null,'bra','परची पै पूरो राशन लिखौ है, पर दुकान ते आधौ ही मिलौ। बाकी अगले हफ्ते देबे कूँ कही है।','पर्ची पर पूरा राशन दर्ज है, लेकिन दुकान से आधा ही मिला। बाकी अगले हफ्ते देने का वादा किया गया है।'],
    ['Bilhaur Dehat','The distribution machine loses network coverage each afternoon. Families are being sent home without grain.',null,'bns','दुपहर होतई राशन बाँटबे वाली मशीन में नेटवर्क चलो जात है। लोगन खों बिना अनाज लए घर लौटनो पड़त है।','हर दोपहर राशन वितरण की मशीन का नेटवर्क चला जाता है। परिवारों को बिना अनाज दिए घर भेजा जा रहा है।']
  ]],
  'city-water': ['water', [
    ['Govind Nagar','The shared handpump by the market has run dry. It is the only public source for our lane and families walk a kilometre for water.',null,'bjj','बजार लगे हमाई गली कौ एकौ सरकारी हैंडपंप सूखि गओ है। पानी लैबे काजे घरन के लोग एक किलोमीटर पैदल जात हैं।','बाज़ार के पास हमारी गली का इकलौता सार्वजनिक हैंडपंप सूख गया है। परिवारों को पानी लेने एक किलोमीटर पैदल जाना पड़ता है।','Govind Nagar market handpump'],
    ['Barra','The supply pipe below the lane is leaking through the paving. Water pressure drops before it reaches the upper floors.',null,'ur','گلی کے فرش کے نیچے پانی کا پائپ رس رہا ہے۔ پانی اوپر کی منزلوں تک پہنچتے پہنچتے اتنا کم ہو جاتا ہے کہ نل سے بس دھار ٹپکتی ہے۔','गली के फ़र्श के नीचे पानी का पाइप रिस रहा है। ऊपरी मंज़िलों तक पहुँचते-पहुँचते पानी का दबाव बहुत कम हो जाता है।'],
    ['Govind Nagar','The handpump at the market gives no water even after repeated pumping. Our neighbours fetch water from another lane.',null,'hi','गोविंद नगर के बाजार वाले हैंडपंप से बार-बार चलाने पर भी पानी नहीं आ रहा है। पड़ोस के लोग दूसरी गली से पानी लाते हैं।','The handpump at the market gives no water even after repeated pumping. Our neighbours fetch water from another lane.','Govind Nagar market handpump'],
    ['Kakadeo','A broken public tap runs all night outside the bus stop. A replacement valve is needed.',null,'awa','बस अड्डे के बाहेर सरकारी नल टूट गवा है। रात भर पानी बहत रहत है। ओकरे वाल्व का बदलवाय दीजिए।','बस स्टॉप के बाहर सार्वजनिक नल टूट गया है। रात भर पानी बहता रहता है। उसका वाल्व बदलवाएँ।'],
    ['Kidwai Nagar','The repaired supply line still delivers water for only ten minutes each morning.',null,'bho','पाइप के मरम्मत हो गइल, बाकिर अबहियो रोज भोर में दस मिनटे पानी आवेला।','पाइप की मरम्मत के बाद भी रोज़ सुबह सिर्फ़ दस मिनट पानी आता है।'],
    ['Gujaini','The community tank has not filled for two days. The school kitchen is buying water for cooking.',null,'bra','दो दिन ते मोहल्ले की टंकी नायँ भरी। स्कूल में रसोई के लैं पानी मोल लेनो पड़ रहौ है।','मोहल्ले की टंकी दो दिन से नहीं भरी है। स्कूल की रसोई के लिए पानी खरीदना पड़ रहा है।'],
    ['Arya Nagar','The isolation valve beside the park is stuck shut. The last row of houses receives no water.',null,'bns','पार्क के बगल को वाल्व बंदई में अटक गओ है। आखिरी कतार के घरन में पानी नईं पहुँच रओ।','पार्क के पास का वाल्व बंद स्थिति में अटक गया है। आखिरी कतार के घरों में पानी नहीं पहुँच रहा है।'],
    ['Govind Nagar','The drinking water cooler at the public shelter switches on but no water comes out.',null,'bjj','रैन बसेरा मा पानी कौ कूलर चलत तौ है मगर नल ते पानी कछू नाईं निकरत।','रैन बसेरे का वाटर कूलर चालू होता है, लेकिन उससे पानी नहीं निकलता।'],
    ['Barra','A blocked drain is backing up around the water standpost. The water supply itself is working.','sanitation','ur','سرکاری نل کے پاس نالی بند ہے اور گندا پانی واپس آ کر نل کے گرد جمع ہو رہا ہے۔ نل سے پانی ٹھیک آ رہا ہے۔','सार्वजनिक नल के पास नाली बंद है। गंदा पानी वापस आकर नल के चारों ओर जमा हो रहा है। नल की जलापूर्ति ठीक है।'],
    ['Shastri Nagar','Our street has had low water pressure since the municipal line was extended to the next block.',null,'hi','जब से नगर निगम ने पानी की लाइन अगले ब्लॉक तक बढ़ाई है, हमारी गली के नलों में पानी का दबाव कम हो गया है।'],
    ['Shastri Nagar','मरम्मत के बाद भी सुबह नल से बदबूदार पानी आ रहा है। कृपया पानी का नमूना जाँचें।',null,'hi','मरम्मत के बाद भी सुबह नल से बदबूदार पानी आ रहा है। कृपया पानी का नमूना जाँचें।','The tap water still smells bad in the morning after the repair. Please test a water sample.']
  ]],
  'rural-water': ['water', [
    ['Bara Gaon','The school handpump handle has snapped. Children have to cross the main road to get drinking water.',null,'awa','स्कूल के हैंडपंप क हत्था टूटि गवा है। पिए क पानी लै आवै खातिर लरिकन का बड़ी सड़क पार करै पड़त है।','स्कूल के हैंडपंप का हत्था टूट गया है। बच्चों को पीने का पानी लेने के लिए मुख्य सड़क पार करनी पड़ती है।'],
    ['Baramau','The village pump starts but cannot lift water to the overhead tank. Three hamlets have missed supply.',null,'bho','गाँव के पंप चालू होला बाकिर पानी ऊपरवाली टंकी तक ना चढ़त बा। तीन गो टोला में पानी नइखे पहुँचल।','गाँव का पंप चालू होता है, लेकिन ऊपर की टंकी तक पानी नहीं चढ़ता। तीन मजरों में पानी नहीं पहुँचा है।'],
    ['Bara Daulatpur','गाँव के नल का पानी पीला है। बस्ती के तीनों नलों में यही समस्या है।',null,'bra','गाम के नल ते पीरो पानी आय रहौ है। बस्ती के तीनौं नलन में यही दिक्कत है।','The water from all three taps in our village is yellow.'],
    ['Barauli, Bilhaur','A joint on the supply main leaks into a field whenever the pump starts. The farthest lane remains dry.',null,'bns','पंप चलतई बड़ी पाइप को जोड़ रिसन लगत है अउर पानी खेत में बह जात है। आखिरी गली तलक पानी नईं पहुँचत।','पंप चलने पर मुख्य पाइप का जोड़ रिसने लगता है और पानी खेत में बह जाता है। आखिरी गली तक पानी नहीं पहुँचता।'],
    ['Binaur Pratham','The cattle trough line was repaired but the public drinking water point nearby still has no flow.',null,'bjj','जानवरन की हौदी वाली लाइन तौ बनि गई, पै पास मा पीबे के पानी वाले नल ते अबहूँ पानी नाईं आवत।','पशुओं की हौदी की लाइन ठीक हो गई है, लेकिन पास के सार्वजनिक पेयजल नल से अब भी पानी नहीं आता।']
  ]],
  'city-power': ['power', [
    ['Kakadeo','One phase has been out since last night. The apartment water pumps cannot run.',null,'ur','کل رات سے بجلی کا ایک فیز بند ہے۔ عمارت میں پانی چڑھانے والے پمپ نہیں چل پا رہے ہیں۔','कल रात से बिजली का एक फेज़ बंद है। इमारत में पानी चढ़ाने वाले पंप नहीं चल पा रहे हैं।'],
    ['Kidwai Nagar','Several service connections lose power whenever the market opens. Please check the distribution box capacity.',null,'hi','बाज़ार खुलते ही कई कनेक्शनों की बिजली चली जाती है। कृपया जाँचें कि वितरण बॉक्स इतना भार सँभाल पा रहा है या नहीं।'],
    ['Barra','The voltage fluctuates each evening. Fans stop and lights dim in the entire block.',null,'awa','रोज साँझ होतै वोल्टेज घटत-बढ़त है। पूरे ब्लॉक मा पंखा रुकि जात हैं अउर बत्ती मंद होइ जात है।','हर शाम वोल्टेज घटता-बढ़ता है। पूरे ब्लॉक के पंखे रुक जाते हैं और बत्तियाँ मंद पड़ जाती हैं।'],
    ['Arya Nagar','A temporary supply cable was removed after road work and the lane was never reconnected.',null,'bho','सड़क के काम खतम भइला पर अस्थायी तार हटा लिहल गइल। एकरा बाद हमनी के गली के बिजली फेरु ना जोड़ल गइल।','सड़क का काम खत्म होने पर अस्थायी तार हटा दिया गया। उसके बाद हमारी गली की बिजली फिर नहीं जोड़ी गई।'],
    ['Gujaini','The transformer was serviced yesterday but the homes behind the dispensary still have no electricity.',null,'bra','कल ट्रांसफार्मर ठीक करि गए, पै दवाखाने के पीछे वारे घरन में अबहूँ बिजली नायँ आई।','कल ट्रांसफार्मर की मरम्मत हुई, लेकिन दवाखाने के पीछे के घरों में अभी भी बिजली नहीं आई।']
  ]],
  'rural-power': ['power', [
    ['Baranda','A feeder fault has shut the village water pump and the health subcentre has switched to backup power.',null,'bns','फीडर बिगर गओ है, गाँव को पानी को पंप बंद हो गओ। उप स्वास्थ्य केंद्र में अब दूसरी व्यवस्था से बिजली चल रई है।','फीडर खराब होने से गाँव का पानी का पंप बंद है। स्वास्थ्य उपकेंद्र में वैकल्पिक बिजली का इस्तेमाल हो रहा है।'],
    ['Bilhaur Dehat','The transformer trips repeatedly during irrigation hours, interrupting domestic supply too.',null,'bjj','सिंचाई के बखत ट्रांसफार्मर बार-बार ट्रिप होइ जात है। साथ मा घरन की बिजली हू चली जात है।','सिंचाई के समय ट्रांसफार्मर बार-बार ट्रिप होता है। साथ में घरों की बिजली भी चली जाती है।'],
    ['Barai Garh','आँधी के बाद से आधे गाँव की बिजली बंद है। बाकी गाँव में आपूर्ति सामान्य है।',null,'ur','آندھی کے بعد سے آدھے گاؤں میں بجلی بند ہے۔ باقی گاؤں میں بجلی معمول کے مطابق آ رہی ہے۔','Half the village has had no electricity since the storm. Supply is normal elsewhere in the village.'],
    ['Bara Gaon','The agricultural feeder works but the household connection to the eastern hamlet was not restored.',null,'hi','खेती वाले फीडर में बिजली आ रही है, लेकिन पूर्वी मजरे के घरों का कनेक्शन अब तक बहाल नहीं हुआ है।'],
    ['Bara Daulatpur','The replaced transformer serves the main village but two lanes still have very low voltage.',null,'awa','नवा ट्रांसफार्मर लगै के बाद गाँव के बीच मा बिजली ठीक है, मुला दुइ गली मा अबहूँ वोल्टेज बहुत कम है।','नया ट्रांसफार्मर लगने के बाद गाँव के मुख्य हिस्से में बिजली ठीक है, लेकिन दो गलियों में अभी भी वोल्टेज बहुत कम है।']
  ]],
  'city-roads': ['roads', [
    ['Govind Nagar','An unfilled trench at the market entrance forces pedestrians into moving traffic.',null,'bho','बाजार के मुहाना पर खोदल खाई अबहीं ले भरल नइखे। पैदल चले वालन के गाड़ी के बीच से निकले के पड़त बा।','बाज़ार के प्रवेश पर खोदी गई खाई अभी तक नहीं भरी गई है। पैदल चलने वालों को गाड़ियों के बीच से निकलना पड़ता है।'],
    ['Barra','The road surface has sunk over a recently repaired sewer. The depression fills with water after rain.',null,'bra','जहाँ अबहीं सीवर की मरम्मत भई थी, उहाँ सड़क धँसि गई है। बरखा के बाद गड्ढे में पानी भरि जात है।','हाल ही में मरम्मत किए गए सीवर के ऊपर सड़क धँस गई है। बारिश के बाद गड्ढे में पानी भर जाता है।'],
    ['Shastri Nagar','The footpath ramp ends at a raised kerb. Wheelchair users cannot reach the clinic entrance.',null,'bns','फुटपाथ की ढलान जहाँ खतम होत है उतै ऊँची किनारी है। पहिया वाली कुर्सी से दवाखाने के फाटक तक नईं जा पात।','फुटपाथ की ढलान के अंत में ऊँचा किनारा है। व्हीलचेयर से दवाखाने के प्रवेश तक पहुँचना संभव नहीं है।'],
    ['Arya Nagar','Loose paver blocks at the crossing rock underfoot. The temporary patch washed away.',null,'bjj','चौराहे पै बिछे ब्लॉक ढीले हैं, पाँव धरतई हिलत हैं। जो थोड़ी मरम्मत भई ती वा बरखा मा बहि गई।','चौराहे पर बिछे ब्लॉक ढीले हैं और पैर रखते ही हिलते हैं। अस्थायी मरम्मत बारिश में बह गई।'],
    ['Kakadeo','The contractor resurfaced the junction but left a deep edge at the entrance to our lane.',null,'ur','ٹھیکیدار نے چوراہے پر نئی سڑک بچھائی ہے مگر ہماری گلی کے موڑ پر اتنا اونچا کنارہ چھوڑ دیا ہے کہ گاڑی اتارنا مشکل ہے۔','ठेकेदार ने चौराहे पर नई सड़क बनाई है, लेकिन हमारी गली के मोड़ पर इतना ऊँचा किनारा छोड़ दिया है कि गाड़ी उतारना मुश्किल है।']
  ]],
  'rural-roads': ['roads', [
    ['Barauli, Ghatampur','A washed-out approach to the culvert blocks the school van. A temporary path is needed.',null,'hi','पुलिया तक जाने वाला रास्ता पानी में बह गया है। स्कूल की वैन नहीं निकल पा रही है। फिलहाल एक अस्थायी रास्ता बनवा दें।'],
    ['Bhatpura Shivrajpur','The last stretch of the village road is impassable after rain. Milk collection vehicles no longer come here.',null,'awa','बरखा के बाद गाँव के रास्ते क आखिरी हिस्सा से गाड़ी निकरि नाहीं पावत। दूध लै जाय वाली गाड़ी अब इहाँ आवै बंद होइ गई है।','बारिश के बाद गाँव की सड़क के आखिरी हिस्से से गाड़ियाँ नहीं निकल पातीं। दूध लेने वाली गाड़ी अब यहाँ नहीं आती।'],
    ['Bhaunatpur','The shoulder has collapsed beside the irrigation channel. Two vehicles cannot pass safely.',null,'bho','नहर के किनारे सड़क के पटरी धँस गइल बा। दू गो गाड़ी एक साथ सुरक्षित ढंग से ना निकल सकेली स।','सिंचाई की नहर के किनारे सड़क की पटरी धँस गई है। दो गाड़ियाँ एक साथ सुरक्षित रूप से नहीं निकल सकतीं।'],
    ['Binaur Pratham','The bus stop lane was gravelled but the drain outlet still cuts across the road.',null,'bra','बस अड्डे वारी गली में गिट्टी डालि दी है, पै नाली कौ पानी अबहूँ सड़क के आरपार बहत है।','बस स्टॉप की गली में गिट्टी डाल दी गई है, लेकिन नाली का पानी अब भी सड़क के आरपार बहता है।'],
    ['Baramau','The repaired crossing is open again but the raised lip catches bicycle wheels.',null,'bns','मरम्मत के बाद चौराहो खुल गओ है, पै ऊँची रह गई किनारी में साइकिल के पहिया फँस जात हैं।','मरम्मत के बाद चौराहा खुल गया है, लेकिन ऊँचे किनारे में साइकिल के पहिए फँस जाते हैं।']
  ]],
  'pwd-roads': ['roads', [
    ['Bilhaur Dehat','A section of guardrail is missing at the bend on the PWD approach road to the bridge.',null,'bjj','पुल कन्नै जाबे वाली पीडब्ल्यूडी की सड़क पै मोड़ लगे कुछ दूर तक बचाव वाली रेलिंग नाईं है।','पुल तक जाने वाली पीडब्ल्यूडी की सड़क के मोड़ पर कुछ दूर तक सुरक्षा रेलिंग नहीं है।'],
    ['Bara Gaon','Heavy vehicles have broken the edge of the main district road. Buses now stop in the traffic lane.',null,'ur','بھاری گاڑیوں سے ضلع کی مرکزی سڑک کا کنارہ ٹوٹ گیا ہے۔ اب بسیں سواری اتارنے کے لیے بیچ سڑک پر رکتی ہیں۔','भारी गाड़ियों से ज़िले की मुख्य सड़क का किनारा टूट गया है। अब बसें सवारी उतारने के लिए सड़क के बीच में रुकती हैं।'],
    ['Bhautikhera','The bridge expansion joint on the district road has a gap wide enough to catch a cycle tyre.',null,'hi','जिला मार्ग के पुल पर दो हिस्सों के बीच इतनी चौड़ी दरार है कि साइकिल का पहिया उसमें फँस सकता है।'],
    ['Baranda','Potholes remain along the state road near the village turn. Please coordinate a lane closure for patching.',null,'awa','गाँव के मोड़ लगे राज्य वाली सड़क मा अबहूँ गड्ढा हैं। एक पटरी थोड़ी देर रोकि के मरम्मत कराय दीजिए।','गाँव के मोड़ के पास राज्य मार्ग पर अभी भी गड्ढे हैं। मरम्मत के लिए कुछ देर एक लेन बंद करने की व्यवस्था करें।'],
    ['Bara Daulatpur','The resurfaced highway approach has no visible lane markings at the school crossing.',null,'bho','हाईवे से जुड़े वाली सड़क फेर से बनल बा, बाकिर स्कूल वाला पार करे के जगह पर लेन के लकीर लउकत नइखे।','हाईवे से जुड़ने वाली सड़क दोबारा बनी है, लेकिन स्कूल के पास सड़क पार करने की जगह पर लेन के निशान नहीं दिख रहे।']
  ]],
  'child-development': ['anganwadi', [
    ['Gujaini','The Anganwadi drinking water filter has failed. Staff are carrying water from a neighbouring building.',null,'bra','आँगनबाड़ी कौ पानी छानबे वारौ फिल्टर खराब है। कर्मचारी बगल की इमारत ते पानी ढोय के लाय रहे हैं।','आँगनवाड़ी का पानी छानने वाला फ़िल्टर खराब है। कर्मचारी पास की इमारत से पानी ढोकर ला रहे हैं।'],
    ['Bara Gaon','The centre roof leaks over the learning area and mats need to be moved after every shower.',null,'bns','केंद्र में जहाँ बच्चन खों पढ़ावत हैं, उतै छत टपकत है। हर बरखा में चटाइयाँ हटाउन पड़त हैं।','केंद्र में जहाँ बच्चों को पढ़ाया जाता है, वहाँ छत टपकती है। हर बारिश के बाद चटाइयाँ हटानी पड़ती हैं।'],
    ['Barra','आँगनवाड़ी में दो हफ्ते से पूरक पोषण का वितरण नहीं हुआ है। अगली तारीख भी नहीं बताई गई।',null,'bjj','आँगनबाड़ी मा दुई हफ्ता ते पोषाहार नाईं बँटो। अगली दाईं कब बँटिहै, ई हू नाईं बताओ।','The Anganwadi centre has not distributed supplementary nutrition for two weeks. No date for the next distribution has been given.'],
    ['Bilhaur Dehat','The weighing scale at the Anganwadi does not return to zero. Growth checks have been postponed.',null,'ur','آنگن واڑی کا ترازو وزن لینے کے بعد صفر پر واپس نہیں آتا۔ بچوں کی نشوونما کی جانچ ملتوی کر دی گئی ہے۔','आँगनवाड़ी का तराजू तौलने के बाद शून्य पर वापस नहीं आता। बच्चों के विकास की जाँच स्थगित कर दी गई है।'],
    ['Govind Nagar','The toilet was repaired but the door latch is missing and the centre cannot reopen it for children.',null,'hi','शौचालय की मरम्मत हो गई है, लेकिन दरवाज़े पर कुंडी नहीं लगी। इस वजह से केंद्र इसे बच्चों के लिए खोल नहीं पा रहा है।']
  ]],
  'city-sanitation': ['sanitation', [
    ['Kidwai Nagar','Sewage has entered several ground-floor courtyards. The drain near the lane entrance is blocked.',null,'awa','गली के मुहाने प नाली बंद है। नीचे वाले कई घरन के अँगना मा सीवर क पानी घुसि गवा है।','गली के प्रवेश पर नाली बंद है। भूतल के कई घरों के आँगन में सीवर का पानी घुस गया है।'],
    ['Kakadeo','The waste collection cart cannot enter our lane. Refuse has piled up beside the vegetable stalls.',null,'bho','कूड़ा उठावे वाली गाड़ी हमनी के गली में घुस ना पावेले। तरकारी के दुकानन के बगल में कूड़ा जमा हो गइल बा।','कूड़ा उठाने वाली गाड़ी हमारी गली में नहीं आ पाती। सब्ज़ी की दुकानों के पास कूड़ा जमा हो गया है।'],
    ['Arya Nagar','The communal dustbin has a cracked base and leaks onto the walking path.',null,'bra','सबके काम आवे वारे कूड़ेदान कौ तल्लौ चटक गयौ है। उते से गंदौ पानी पैदल चलबे वारे रास्ते पै रिसत है।','सार्वजनिक कूड़ेदान का तला चटक गया है। उससे गंदा पानी पैदल रास्ते पर रिस रहा है।'],
    ['Shastri Nagar','A desilting crew cleared the drain but left the wet sludge outside our houses.',null,'bns','सफाई वारे नाली तो साफ कर गए, पै गीली कीचड़ हमाए घरन के आगें छोड़ गए हैं।','सफ़ाई कर्मचारी नाली साफ़ कर गए, लेकिन गीली गाद हमारे घरों के सामने छोड़ गए हैं।'],
    ['Barra','The public toilet reopened after cleaning but the washbasins still have no water.',null,'bjj','सफाई के बाद सार्वजनिक शौचालय खुलि गओ, पै हाथ धोबे वाले नलन मा अबहूँ पानी नाईं आवत।','सफ़ाई के बाद सार्वजनिक शौचालय खुल गया, लेकिन हाथ धोने वाले नलों में अभी भी पानी नहीं है।']
  ]],
  'rural-sanitation': ['sanitation', [
    ['Barai Garh','Standing wastewater has cut off the path between the primary school and the village centre.',null,'ur','پرائمری اسکول اور گاؤں کے بیچ کے راستے پر گندا پانی جمع ہے۔ اب وہاں سے پیدل گزرنا بھی ممکن نہیں۔','प्राथमिक विद्यालय और गाँव के बीच के रास्ते पर गंदा पानी जमा है। वहाँ से पैदल निकलना भी संभव नहीं है।'],
    ['Barauli, Bilhaur','The community toilet soak pit is full. Wastewater is spreading into the adjacent field.',null,'hi','सामुदायिक शौचालय का सोख्ता भर गया है। गंदा पानी बगल के खेत में फैल रहा है।'],
    ['Binaur Pratham','Village waste collection has stopped since the cart axle broke last week.',null,'awa','पिछले हफ्ते कूड़ा वाली गाड़ी क धुरा टूटि गवा। तब ते गाँव मा कूड़ा उठै बंद है।','पिछले हफ्ते कूड़ा गाड़ी का धुरा टूट गया। तब से गाँव में कूड़ा उठना बंद है।'],
    ['Bhaunatpur','नाली साफ की गई लेकिन निकाला हुआ कचरा रास्ते में पड़ा है। बारिश में फिर नाली भर जाती है।',null,'bho','नाली साफ भइल बाकिर निकालल कचरा रस्ता परे पड़ल बा। बरखा में फेर से नाली भर जाले।','The drain was cleaned, but the waste was left on the road. Rain washes it back into the drain.'],
    ['Baranda','The village compost enclosure has no gate. Animals scatter the waste back onto the access road.',null,'bra','गाम में खाद बनबे वारी जगह कौ फाटक नायँ है। जानवर कूड़ौ फेर ते रास्ते पै फैलाय देत हैं।','गाँव में खाद बनाने वाली जगह का फाटक नहीं है। जानवर कूड़ा फिर से रास्ते पर फैला देते हैं।']
  ]],
  'district-intake': ['roads', [
    ['Kanpur Cantonment','A broken drain cover lies at the boundary of the cantonment and city limits. Please confirm which team maintains it.','sanitation','bns','छावनी अउर नगर की हद पै नाली को ढक्कन टूटो पड़ो है। बताओ जेकी देखरेख कौन विभाग खों करनो है।','छावनी और नगर की सीमा पर नाली का ढक्कन टूटा है। कृपया बताइए कि इसकी देखरेख किस विभाग की ज़िम्मेदारी है।'],
    ['Kalyanpur outskirts','The link road near the last bus stop is damaged. Residents are unsure whether the road is rural or municipal.',null,'bjj','आखिरी बस अड्डे लगे जोड़ वाली सड़क खराब है। समझ मा नाईं आवत कि ई गाँव की सड़क है कि नगर निगम की।','आखिरी बस स्टॉप के पास की संपर्क सड़क खराब है। यह स्पष्ट नहीं है कि सड़क गाँव के अधिकार में है या नगर निगम के।'],
    ['Barauli','The handpump beside the old school no longer works. There are two villages of this name and the tehsil needs confirmation.','water','ur','پرانے اسکول کے پاس کا ہینڈ پمپ بند ہے۔ اس نام کے دو گاؤں ہیں، اس لیے پہلے تحصیل کی تصدیق کر لیجیے۔','पुराने स्कूल के पास का हैंडपंप बंद है। इस नाम के दो गाँव हैं, इसलिए पहले तहसील की पुष्टि करें।'],
    ['Barra','The street inside the housing colony needs resurfacing. The association says the road has been handed to the municipal team.',null,'hi','कॉलोनी की अंदरूनी सड़क दोबारा बनवानी है। सोसाइटी के मुताबिक सड़क नगर निगम को सौंपी जा चुकी है।'],
    ['Kanpur Cantonment','The lane outside the market has missed collection for six days. The two collection crews each refer us to the other.','sanitation','awa','बजार के बाहेर वाली गली मा छः दिन ते कूड़ा नाहीं उठा। दुइनौ टोली एक-दूसरे के लगे पठवत हैं।','बाज़ार के बाहर की गली में छह दिन से कूड़ा नहीं उठा। दोनों टीमें हमें एक-दूसरे के पास भेज रही हैं।']
  ]],
  'priority-review': ['power', [
    ['Barra','A live wire is hanging across the lane after a pole fell. Residents are staying clear and emergency services have been alerted.',null,'bho','खंभा गिरला के बाद गली के आरपार करंट वाला तार लटकत बा। लोग दूर बा आ आपात सेवा के खबर दे दिहल गइल बा।','खंभा गिरने के बाद गली के आरपार बिजली का चालू तार लटक रहा है। लोग दूर हैं और आपात सेवा को सूचना दे दी गई है।'],
    ['Govind Nagar','Sparks are coming from the junction box next to the school gate. The entrance has been closed.',null,'bra','स्कूल के फाटक के बराबर वाले बिजली के बक्से ते चिंगारी निकरि रही हैं। फाटक बंद करि दियौ है।','स्कूल के फाटक के पास बिजली के बक्से से चिंगारियाँ निकल रही हैं। फाटक बंद कर दिया गया है।'],
    ['Kakadeo','An uncovered manhole is hidden under floodwater at a busy crossing. People are being redirected.','sanitation','bns','भीड़ वारे चौराहे पै पानी भर गओ है। खुलो मैनहोल पानी में दिखत नईं आय। लोगन खों दूसरे रस्ते से निकार रए हैं।','व्यस्त चौराहे पर पानी भरा है। खुला मैनहोल पानी में दिखाई नहीं देता। लोगों को दूसरे रास्ते से भेजा जा रहा है।'],
    ['Bilhaur Dehat','A culvert has partly collapsed across the only road to the health centre. Vehicles have been stopped.','roads','bjj','स्वास्थ्य केंद्र जाबे की एकौ सड़क पै पुलिया कौ कुछ हिस्सा ढहि गओ है। गाड़ियन कूँ रोकि दओ गओ है।','स्वास्थ्य केंद्र जाने वाली इकलौती सड़क पर पुलिया का कुछ हिस्सा ढह गया है। गाड़ियाँ रोक दी गई हैं।'],
    ['Kidwai Nagar','A damaged pole is leaning over the bus shelter. The shelter has been cleared while the supply team is contacted.',null,'ur','بس کے سائبان کے اوپر بجلی کا خراب کھمبا جھک گیا ہے۔ جگہ خالی کرا دی گئی ہے اور بجلی کے محکمے سے رابطہ کیا جا رہا ہے۔','बस स्टॉप की छत के ऊपर बिजली का खराब खंभा झुक गया है। जगह खाली करा दी गई है और बिजली विभाग से संपर्क किया जा रहा है।']
  ]]
};

// Render old and new demo seeds identically without resetting saved approvals,
// evidence, assignments or follow-up state. Never substitute a live description.
const localized=new Map();
const translations=new Map();
for (const [,pool] of Object.values(examples)) {
  for (const [,source,,language,description,alternate] of pool) {
    const display={description,demoLanguage:language};
    const originalHindi=/\p{Script=Devanagari}/u.test(source);
    translations.set(description,{
      hi:language==='hi'?description:originalHindi?source:alternate,
      en:originalHindi?alternate:source,
    });
    localized.set(source,display);
    localized.set(description,display);
  }
}
export function demoReport(data) {
  return data.demo===true ? localized.get(data.description) : undefined;
}

export function demoTranslations(data) {
  return translations.get(demoReport(data)?.description);
}
