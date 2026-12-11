// Understanding by ideas instead of fixed phrases.
//
// rules.ts knows exact phrases ("agli tareekh"). People rarely say the exact
// phrase: "mujhe court kab jaana hai" asks the same thing. Here each idea
// (when, court, finish, bring, paper, free, lawyer…) is a list of word
// beginnings in ten languages, and a question is recognised by the ideas in it:
// WHEN + COURT is the next date, WHEN + FINISH is how long the case will take.
//
// A cue matches the start of a word, because Indian languages add endings
// (मुलगा → मुलालाही, மகன் → மகனுக்கும்). A cue ending in "$" must be the whole
// word; use it for short words and for ones that begin people's names. A cue
// starting with "*" may begin inside a word (ஜாமீன்னா: "what is bail").

import type { Intent } from "@/core/domain/types";

/** Lower case, one spelling for nasals and nuktas, no joiners or punctuation. */
export function normalize(text: string): string {
  return ` ${text
    .toLowerCase()
    .normalize("NFC")
    // Nuktas (ज़ / ज, ਖ਼ / ਖ); decomposed first so precomposed letters match too.
    .normalize("NFD")
    .replace(/[़਼]/g, "")
    .normalize("NFC")
    // Speech-to-text spells nasals either way (जाऊँगा / जाऊंगा); treat them alike.
    .replace(/ँ/g, "ं")
    // Joiners inside words, and apostrophes ("that's").
    .replace(/[​-‍⁠'’]/g, "")
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
}

const words = (list: string) => list.split(/\s*[,\n]\s*/).map((w) => w.trim()).filter(Boolean);

const IDEAS = {
  when: words(`kaunse din, kaun se din, कौन से दिन, কোনদিন, என்னிக்கு, ఏరోజు, ಯಾವತ್ತು, ಯಾವ್ದಿನ, എന്നാ$, എന്നത്തേ, ਕਿਹੜੀ ਤਰੀਕ, ਕਿਸ ਤਰੀਕ, when$, kab$, kis din, kaunsi tareekh, which date, which day, what date, what day, कब$, किस दिन, किस तारीख,
    कौन सी तारीख, कधी, केव्हा, कोणत्या तारखे, कोणत्या दिवशी, কবে, কখন, কোন তারিখ, কোন দিন, எப்போ, எப்ப$, எந்த தேதி, எந்த நாள், என்னைக்கு, என்று$, ఎప్పుడు, ఎప్పటి, ఏ తేదీ, ఏ రోజు, ક્યારે, કઈ તારીખ, કયા દિવસે, કયા દિવસ, ಯಾವಾಗ, ಯಾವ ದಿನ,
    ಯಾವ ತಾರೀಖ, ಎಂದು$, എപ്പോ, എന്നാണ്, എന്ന$, ഏത് തീയതി, ഏത് ദിവസ, ഏതു ദിവസ, ਕਦੋਂ, ਕਦ$, ਕਿਸ ਦਿਨ, ਕਿਹੜੇ ਦਿਨ, ਕਿਹੜੀ ਤਾਰੀਖ`),
  court: words(`case call, வாய்தா, கேஸ் கூப்பிட, केस लागे, केस लगे, কেস উঠবে, കേസ് വിളി, కేసు పిలు, ಕೇಸ್ ಕರೆ, કેસ ચાલ, court, kachahri, kacheri, adalat, hearing, sunwai, sunvai, peshi, tareekh, tarikh, date$, कोर्ट, अदालत, कचहरी, सुनवाई, पेशी,
    तारीख, डेट, न्यायालय, सुनावणी, तारखे, কোর্ট, আদালত, শুনানি, তারিখ, ডেট, கோர்ட், நீதிமன்ற, விசாரணை, தேதி, వాయిదా, కోర్టు, విచారణ, తేదీ, డేట్, హియరింగ్, કોર્ટ, અદાલત, સુનાવણી, તારીખ, મુદત, ಕೋರ್ಟ, ನ್ಯಾಯಾಲಯ, ವಿಚಾರಣೆ, ದಿನಾಂಕ, ತಾರೀಖ,
    ಡೇಟ್, കോടതി, വിചാരണ, ഹിയറിങ്, വാദം, തീയതി, തിയതി, ഡേറ്റ്, ਕੋਰਟ, ਕਚਹਿਰੀ, ਅਦਾਲਤ, ਪੇਸ਼ੀ, ਸੁਣਵਾਈ, ਤਾਰੀਖ, ਤਰੀਕ`),
  go: words(`come$, go$, jaana$, jana$, aana$, जाना$, आना$, जायच, यायच, यायला, যেতে, আসতে, போகணும், போகவேண்டும், வரணும், వెళ్ళాలి, వెళ్లాలి, రావాలి, જવાનું, આવવાનું, ಹೋಗಬೇಕು, ಬರಬೇಕು, പോകേണ്ട, പോകണ, വരണ, വരേണ്ട, ਜਾਣਾ$, ਆਉਣਾ$`),
  next: words(`next$, agli$, agla$, अगली, अगला, नेक्स्ट, पुढची, पुढील, পরের, পরবর্তী, আগামী, அடுத்த, తర్వాతి, తదుపరి, నెక్స్ట్, આગલી, આગળની, હવેની, નેક્સ્ટ, ಮುಂದಿನ, ನೆಕ್ಸ್ಟ್, അടുത്ത, ਅਗਲੀ, ਅਗਲਾ, ਨੈਕਸਟ`),
  finish: words(`finish, end$, ends$, over$, get over, conclude, khatam, khatm, nipat, ख़त्म, खत्म, खतम, निपट, पूरा होगा, फैसला कब, संपेल, संपणार, संपाय, निकाल कधी, निकाली, শেষ, মিটবে, முடியும், முடிய$, முடியு, முடிவு, అయిపో, ముగు, ముగి, పూర్తి,
    પૂરો, પતશે, પતતા, પતી, ખતમ, ಮುಗಿ, ಮುಗಿಯ, തീരു, തീരാ, തീർ, അവസാനി, ਖਤਮ, ਮੁੱਕ, ਨਿਬੜ`),
  howLong: words(`how many more, kitne aur, और कितने, अजून किती, আর কত, இன்னும் எவ்வளவு, இன்னும் எத்தனை, ఇంకా ఎంత, ఇంకా ఎన్ని, હજી કેટલ, હજુ કેટલ, ಇನ್ನೂ ಎಷ್ಟು, ಇನ್ನು ಎಷ್ಟು, ഇനിയും എത്ര, ഇനി എത്ര, ਅਜੇ ਕਿੰਨ, ਹੋਰ ਕਿੰਨੇ, how long, how much time,
    how much longer, how many months, how many years, how far, kitna time, kitna samay, kitne din, kitne saal, kitne mahine, kab tak, kahan tak, kitna aur, aur kitna, कितना टाइम, कितना समय, कितना वक्त, कितने दिन, कितने साल,
    कितने महीने, और कितना, कब तक, कहां तक, कितनी देर, किती वेळ, किती दिवस, किती वर्ष, किती महिने, कुठपर्यंत, कुठवर, कोणत्या टप्प्या, কতদিন, কত দিন, কত সময়, কত বছর, কত মাস, কতদূর, কত দূর, எவ்வளவு நாள், எவ்வளவு காலம், எத்தனை நாள்,
    எத்தனை வருஷ, எத்தனை வருட, எத்தனை மாச, எத்தனை மாத, எவ்வளவு நேரம், எவ்வளவு தூரம், எந்த நிலை, ఎంత టైం, ఎంత టైమ్, ఎంత సమయం, ఎన్ని రోజులు, ఎన్నాళ్ళు, ఎన్నాళ్లు, ఎన్ని సంవత్సరా, ఎన్ని నెలలు, ఎంత కాలం, ఎంతవరకు, ఎంత వరకు, કેટલો ટાઈમ,
    કેટલો ટાઇમ, કેટલો સમય, કેટલા દિવસ, કેટલા વર્ષ, કેટલા મહિના, ક્યાં સુધી, કેટલે સુધી, કેટલો વખત, ಎಷ್ಟು ದಿನ, ಎಷ್ಟು ಸಮಯ, ಎಷ್ಟು ವರ್ಷ, ಎಷ್ಟು ತಿಂಗಳು, ಎಷ್ಟು ಟೈಮ್, ಎಲ್ಲಿಯವರೆಗೆ, ಎಲ್ಲಿವರೆಗೆ, ಎಲ್ಲಿಗೆ ಬಂ, എത്ര സമയം, എത്ര നാൾ, എത്ര ദിവസ,
    എത്ര കാല, എത്ര വർഷ, എത്ര മാസ, എവിടെ വരെ, എവിടം വരെ, എവിടെവരെ, എത്രത്തോളം, ਕਿੰਨਾ ਟਾਈਮ, ਕਿੰਨਾ ਸਮਾਂ, ਕਿੰਨੇ ਦਿਨ, ਕਿੰਨੇ ਸਾਲ, ਕਿੰਨੇ ਮਹੀਨੇ, ਕਿੰਨਾ ਚਿਰ, ਕਿੱਥੇ ਤੱਕ, ਕਿੱਥੋਂ ਤੱਕ, ਕਦੋਂ ਤੱਕ, ਹੋਰ ਕਿੰਨਾ`),
  previous: words(`last time, last hearing, last date, previous, pichli, pichhli, pichle, पिछली, पिछले, लास्ट टाइम, लास्ट डेट, लास्ट हियरिंग, मागच्या, मागील, गेल्या, আগের, আগেরবার, গতবার, গত$, শেষবার, শেষ শুনানি, போன$, கடந்த, முந்தைய, கடைசி, పోయిన,
    గత$, కిందటి, క్రితం, చివరి, લાસ્ટ, છેલ્લી, છેલ્લે, ગઈ$, ગયા$, ગત$, પાછલી, ಕಳೆದ, ಹಿಂದಿನ, ಹೋದ$, ಕೊನೆಯ, കഴിഞ്ഞ, മുമ്പത്തെ, അവസാന, ਪਿਛਲੀ, ਪਿਛਲੇ, ਲਾਸਟ`),
  happened: words(`ఏమయ్యింద, ఏమైంద, happened, did they, did the judge, kya hua, kya huva, hua tha, क्या हुआ, हुआ था, क्या बोला, क्या कहा, काय झाल, काय घडल, काय ठरल, কী হল, কি হল, কী হয়েছি, কি হয়েছি, কী ঘট, কি ঘট, என்ன ஆச்சு, என்னாச்சு, என்ன நடந்த,
    என்ன சொன்ன, ఏమైంది, ఏం జరిగి, ఏమి జరిగి, ఏం అయ్యి, ఏమయ్యి, ఏమయింది, ఏం చెప్ప, શું થયું, શું થયેલ, શું બન્યું, શું કહ્યું, ಏನಾಯ್ತು, ಏನಾಯಿತು, ಏನು ನಡೆಯಿತು, ಏನ್ ಆಯ್ತು, ಏನು ಆಯ್ತು, ಏನು ಹೇಳಿದ, എന്തുണ്ടായി, എന്താണ് സംഭവിച്ച,
    എന്ത് സംഭവിച്ചു, എന്താ സംഭവിച്ച, എന്താണ് നടന്ന, എന്താ നടന്ന, എന്തായി, എന്ത് നടന്നു, ਕੀ ਹੋਇਆ, ਕੀ ਬਣਿਆ, ਕੀ ਹੋਈ, ਕੀ ਕਿਹਾ`),
  after: words(`*नंतर, after this, after that, next$, aage, iske baad, uske baad, ab$, आगे, इसके बाद, उसके बाद, अब$, यानंतर, त्यानंतर, नंतर, पुढे, आता, এরপর, এর পর, তারপর, এবার, সামনে, இதுக்கு அப்புறம், அப்புறம், அடுத்து, அடுத்த, இதற்குப் பிறகு,
    இனி$, பிறகு, దీని తర్వాత, తర్వాత, తరువాత, ఇక$, ముందు, ఇప్పుడు, આના પછી, પછી, આગળ, હવે, ಇದಾದ, ನಂತರ, ಆಮೇಲೆ, ಮುಂದೆ, ಮುಂದಿನ, ಇನ್ನು, ഇതിനു ശേഷം, ഇതിന് ശേഷം, ശേഷം, ഇനി$, അടുത്ത, പിന്നെ, ਇਸ ਤੋਂ ਬਾਅਦ, ਬਾਅਦ, ਅੱਗੇ, ਹੁਣ`),
  willHappen: words(`happens, will happen, going to happen, next step, kya hoga, hone wala, क्या होगा, क्या होने, होने वाला, क्या होता है, क्या प्रोसेस, काय होईल, काय होणार, काय होत, কী হবে, কি হবে, কী হতে, কি হতে, என்ன நடக்கும், என்ன ஆகும்,
    என்ன நடக்க, என்ன ஆகப், என்ன பண்ணுவாங்க, ఏం జరుగు, ఏమి జరుగు, ఏమవు, ఏం అవు, ఏమౌ, શું થશે, શું થવા, શું થાય, શું આવશે, ಏನಾಗು, ಏನು ಆಗು, ಏನಾಗತ್ತೆ, ಏನು ನಡೆಯು, ಏನು ನಡೆಯತ್ತೆ, എന്ത് സംഭവിക്കും, എന്താണ് സംഭവിക്ക, എന്താ സംഭവിക്ക,
    എന്താണ് നടക്ക, എന്താ നടക്ക, എന്ത് നടക്ക, എന്താകും, എന്താവും, എന്താണ് ഉണ്ടാ, ਕੀ ਹੋਵੇਗਾ, ਕੀ ਹੋਊ, ਕੀ ਹੋਣਾ, ਕੀ ਹੋਣ, ਕੀ ਬਣੂ`),
  paper: words(`कौन कौन से कागज, paper, document, aadhaar, file$, kaagaz, kagaz, kagaj, कागज, कागद, दस्तावेज, डॉक्यूमेंट, डॉक्युमेंट, पेपर, आधार कार्ड, কাগজ, নথি, ডকুমেন্ট, பேப்பர், ஆவண, டாக்குமெ, காகித, కాగిత, పత్రా, పేపర్, డాక్యుమెం, કાગળ,
    દસ્તાવેજ, ડોક્યુમે, પેપર, ಕಾಗದ, ದಾಖಲೆ, ಪೇಪರ್, ಡಾಕ್ಯುಮೆಂ, പേപ്പ, രേഖക, ഡോക്യുമെ, കടലാസ, ਕਾਗਜ, ਦਸਤਾਵੇਜ, ਡਾਕੂਮੈਂਟ, ਪੇਪਰ`),
  bring: words(`लाने$, लानी$, लाऊं, ले आना, आणायच, আনব, ತರೋ, ತರ್ಬೇಕು, ತಗೊಂಡ್, bring, carry, take with, take along, lana$, laana$, lekar, leke$, le jaana, le jana, लाना, लेकर, लेके, ले जाना, ले आऊं, ले जाऊं, साथ में, आणाय, आणू, आणाव, घेऊन, न्याय$,
    न्यायच, সঙ্গে, সাথে, আনতে, নিয়ে, கொண்டு, எடுத்துட்டு, எடுத்து வர, எடுத்துக்கிட்டு, எடுத்துக், తీసుకు, తీసుకె, తీసుకొ, తెచ్చు, తేవాలి, લાવવા, લાવવી, લાવવું, લઈને, લઈ જવા, લઈ આવ, સાથે, ತರಬೇಕು, ತರಲಿ, ತೆಗೆದುಕೊಂಡು, ತಗೊಂಡು, കൊണ്ടുവര,
    കൊണ്ടു വര, കൊണ്ടുപോ, കൊണ്ടു പോ, കരുത, എടുക്കണ, ਲੈ ਕੇ, ਲੈਕੇ, ਲਿਆਉਣ, ਲਿਆਵਾਂ, ਲਿਜਾਣ, ਨਾਲ$`),
  what: words(`what$, which$, kya$, kaun, kaunse, क्या, कौन, काय, कोणत, কী$, কি$, কোন, என்ன, எந்த, என்னென்ன, ఏం$, ఏమి, ఏ$, ఏమేమి, ఏఏ, શું$, કયા, કઈ, કયું, શુ$, ಏನು, ಏನ್, ಯಾವ, ಏನೇನು, എന്ത, ഏത, ਕੀ$, ਕਿਹੜ, ਕੀ ਕੀ`),
  room: words(`courtroom, court room, room number, which room, what time, kitne baje, kaunse kamre, कोर्टरूम, कोर्ट रूम, रूम नंबर, कौन से कमरे, किस कमरे, कितने बजे, किती वाजता, कोणत्या खोली, कोणत्या रूम, কটায়, কটার, কয়টায়, কোন ঘরে, কোন রুমে,
    கோர்ட் ரூம், எந்த ரூம், எந்த அறை, எத்தனை மணி, என்ன டைம், ఎన్ని గంటల, ఏ రూమ్, ఏ గది, ఏ హాల్, કેટલા વાગ્યે, કેટલા વાગે, કયા રૂમ, કયા ઓરડા, ಎಷ್ಟು ಗಂಟೆ, ಯಾವ ರೂಮ್, ಯಾವ ಕೊಠಡಿ, ಯಾವ ಹಾಲ್, എത്ര മണി, ഏത് മുറി, ഏത് റൂ, ഏതു മുറി, ਕਿੰਨੇ ਵਜੇ,
    ਕਿਹੜੇ ਕਮਰੇ, ਕਿਹੜੇ ਰੂਮ`),
  win: words(`win$, winning$, lose$, losing$, chance$, chances$, jeetunga, jeetungi, jeetega, jeetegi, jeetenge, jeet jaun, jeet jaaun, jeet jaoo, jeet pa, jeetne, haar jaun, haar jaaun, haarunga, harunga, case jeet, जीतूं, जीतने, जीतेंगे,
    जीत जा, जीत पा, जीत हो, केस जीत, मुकदमा जीत, हार जा, हारूं, हारने, चांस, चान्स, उम्मीद, जिंक, हरेन, हरणार, हरू$, शक्यता, জিতব, জিতবো, জিতে, জেতা, জেতার, হারব, হেরে, হারার, সম্ভাবনা, চান্স, ஜெயி, ஜெயிச்ச, வெற்றி பெ, வெற்றி கி, தோற்,
    தோத்து, சாதகமா, గెలుస్త, గెలిచే, గెలవ, గెలుపు, ఓడిపో, ఓడి, అవకాశ, જીતીશ, જીતી$, જીતવા, જીતશ, હારી$, હારીશ, હારવા, ચાન્સ, ಗೆಲ್ಲು, ಗೆಲ್ತೀ, ಗೆಲುವು, ಗೆದ್ದ, ಸೋಲು, ಸೋಲ್ತೀ, ಸೋತು, ಸಾಧ್ಯತೆ, ಚಾನ್ಸ್, ജയിക്ക, ജയിക്കു, ജയിക്കാ, തോൽക്ക, തോറ്റ,
    തോൽ, സാധ്യത, ചാൻസ്, ਜਿੱਤਾਂ, ਜਿੱਤਣ, ਜਿੱਤ ਜਾ, ਜਿੱਤੂ, ਜਿੱਤ ਸਕ, ਹਾਰ ਜਾ, ਹਾਰਾਂਗ, ਹਾਰੂੰ, ਹਾਰਨ, ਚਾਂਸ`),
  settle: words(`settle$, compromise, appeal, samjhauta, samjhota, rajinama, raazinama, समझौता, समझौते, राजीनामा, सुलह, अपील, सेटलमेंट, सेटल, तडजोड, समेट$, মিটমাট, আপস, আপোষ, আপোস, আপিল, মীমাংসা, சமரச, சமாதான, அப்பீல், மேல்முறையீடு, రాజీ, అప్పీల,
    సెటిల్, સમાધાન, અપીલ, ಸೆಟಲ್, ರಾಜಿ, ಮೇಲ್ಮನವಿ, ಅಪೀಲ್, ഒത്തുതീർ, അപ്പീൽ, ਸਮਝੌਤ, ਰਾਜੀਨਾਮ, ਅਪੀਲ`),
  should: words(`*லாமா$, should i, should we, what should, what do i do, what can i do, what shall i, is it better, would it be better, do you suggest, do you think i, advise, advice, suggest, kya karun, kya karoon, kya karu, kya karna chahiye,
    chahiye kya, chahiye ya, क्या करूं, क्या करू$, क्या करना चाहिए, चाहिए क्या, चाहिए या, करना ठीक, बेहतर, राय$, सलाह, काय करू, काय करावं, काय करावे, करावी का, करावा का, करावं का, करू का, बदलू का, बदलावा का, सल्ला, উচিত, কী করব,
    কি করব, কী করা, কি করা, পরামর্শ, என்ன செய்ய, என்ன பண்ண, செய்யலாமா, பண்ணலாமா, மாத்தலாமா, மாற்றலாமா, போகலாமா, ஆலோசனை, யோசனை, ఏం చేయ, ఏం చెయ్య, ఏమి చేయ, ఏమి చెయ్య, చేసుకోవాలా, మార్చాలా, మార్చుకోవాలా, వేయాలా, పడాలా, మంచిదా, సలహా,
    શું કરું, શું કરવું, શું કરુ, જોઈએ કે, બદલી નાખું, બદલવો જોઈએ, બદલી દઉં, સલાહ, ಏನು ಮಾಡ, ಏನ್ ಮಾಡ, ಮಾಡಿಕೊಳ್ಳಬೇಕಾ, ಮಾಡಿಕೊಳ್ಳಲಾ, ಬದಲಾಯಿಸಬೇಕಾ, ಬದಲಾಯಿಸಲಾ, ಒಳ್ಳೆಯದಾ, ಸಲಹೆ, എന്ത് ചെയ്യ, എന്തു ചെയ്യ, എന്താണ് ചെയ്യ, എന്താ ചെയ്യ, ചെയ്യണോ,
    മാറ്റണോ, ആക്കണോ, പോകണോ, കൊടുക്കണോ, നല്ലതാണോ, ഉപദേശ, ਕੀ ਕਰਾਂ, ਕੀ ਕਰਨਾ ਚਾਹੀਦਾ, ਚਾਹੀਦਾ ਹੈ ਕਿ, ਕਰ ਲਵਾਂ, ਬਦਲ ਲਵਾਂ, ਬਦਲ ਲੈਣਾ, ਕਰ ਲੈਣਾ ਚਾਹੀਦਾ, ਸਲਾਹ`),
  change: words(`மாத்தி, other lawyer, another lawyer, different lawyer, new lawyer, doosra vakil, dusra vakil, naya vakil, दूसरा वकील, नया वकील, दुसरा वकील, नवीन वकील, অন্য উকিল, নতুন উকিল, வேற வக்கீல், வேறு வக்கீல், புது வக்கீல், వేరే లాయర్,
    కొత్త లాయర్, બીજો વકીલ, નવો વકીલ, ಬೇರೆ ಲಾಯರ್, ಬೇರೆ ವಕೀಲ, ಬೇರೆಯವರ, ಹೊಸ ಲಾಯರ್, വേറെ വക്കീ, പുതിയ വക്കീ, ਹੋਰ ਵਕੀਲ, ਦੂਜਾ ਵਕੀਲ, ਨਵਾਂ ਵਕੀਲ, change, badal, बदल, বদল, পাল্টা, மாத்த, மாற்ற, మార్చ, మార్చు, બદલ, ಬದಲ, മാറ്റ, ਬਦਲ`),
  lawyer: words(`lawyer, advocate, vakil, vakeel, वकील, वकिल, ॲडव्होकेट, लॉयर, উকিল, আইনজীবী, অ্যাডভোকেট, வக்கீல், வழக்கறிஞ, லாயர், లాయర్, వకీల్, వకీలు, న్యాయవాది, అడ్వకేట్, વકીલ, ವಕೀಲ, ಲಾಯರ್, വക്കീ, അഭിഭാഷക, ലോയ, ਵਕੀਲ`),
  free: words(`free$, free of cost, without paying, muft, मुफ्त, मुफत, फ्री, निशुल्क, नि शुल्क, सरकारी वकील, बिना पैसे, मोफत, विनामूल्य, फुकट, বিনা পয়সা, বিনামূল্যে, বিনা খরচ, ফ্রি, ফ্রী, সরকারি উকিল, இலவச, ஃப்ரீ, காசு இல்லாம, ఉచిత, ఫ్రీ,
    ప్రభుత్వ లాయర్, મફત, ફ્રી, વિના મૂલ્યે, સરકારી વકીલ, ಉಚಿತ, ಫ್ರೀ, ಪುಕ್ಕಟೆ, ಸರ್ಕಾರಿ ವಕೀಲ, സൗജന്യ, ഫ്രീ, ഫീസില്ലാ, ਮੁਫਤ, ਫਰੀ, ਫ੍ਰੀ, ਸਰਕਾਰੀ ਵਕੀਲ`),
  noMoney: words(`afford, no money, dont have money, cannot pay, cant pay, paise nahi, paisa nahi, पैसे नही, पैसा नही, पैसे नाही, টাকা নেই, টাকা নাই, পয়সা নেই, সামর্থ্য, காசு இல்ல, பணம் இல்ல, பணமில்ல, வசதி இல்ல, డబ్బు లేదు, డబ్బులు లేవు,
    డబ్బుల్లేవు, స్తోమత, પૈસા નથી, ದುಡ್ಡಿಲ್ಲ, ದುಡ್ಡು ಇಲ್ಲ, ಹಣ ಇಲ್ಲ, ಹಣವಿಲ್ಲ, പണമില്ല, പണം ഇല്ല, കാശില്ല, കാശ് ഇല്ല, ਪੈਸੇ ਨਹੀਂ, ਪੈਸੇ ਨਹੀ, ਪੈਸਾ ਨਹੀਂ`),
  law: words(`legal, kanuni, kanooni, कानूनी, कायदेशीर, कायदा, আইনি, আইনী, சட்ட, న్యాయ సహ, లీగల్, કાનૂની, કાયદાકીય, ಕಾನೂನು, ನ್ಯಾಯಿಕ, നിയമ, ਕਾਨੂੰਨੀ`),
  remind: words(`remind, yaad dila, yaad kara, yaad karva, याद दिला, याद करा, याद करवा, रिमाइंड, रिमांइड, आठवण, रिमाइंडर, মনে করিয়ে, মনে করা, রিমাইন্ড, ஞாபகப்படுத்த, ஞாபக, நினைவூட்ட, நினைவு படுத்த, நினைவுபடுத்த, ரிமைண்ட, గుర్తు, గుర్తుచే, రిమైండ,
    યાદ કર, યાદ અપાવ, યાદ દેવડાવ, રિમાઇન્ડ, રિમાઈન્ડ, ನೆನಪಿಸ, ನೆನಪು, ನೆನಪಿ, ಜ್ಞಾಪಿಸ, ರಿಮೈಂಡ, ഓർമ്മ, ഓർമിപ്പ, ഓര്‍മ്മ, റിമൈൻഡ, ਯਾਦ ਕਰ, ਯਾਦ ਦਿਵਾ, ਯਾਦ ਦੁਆ, ਰਿਮਾਈਂਡ, ਰੀਮਾਈਂਡ`),
  before: words(`early$, beforehand, पहिले से, પહેલેથી, ಮೊದಲೇ, ಮುಂಚಿತ, നേരത്തെ, നേരത്തേ, ਪਹਿਲੋਂ, before, one day prior, in advance, pehle, pahle, पहले, आधी$, अगोदर, আগে, முன்னாடி, முன்பு, முன்னால, முன்னரே, ముందు, ముందే, ముందుగా, પહેલા, અગાઉ, ಮುಂಚೆ,
    ಮೊದಲು, ಮುನ್ನ, മുമ്പ, മുൻപ, മുന്നേ, തലേ, ਪਹਿਲਾਂ, ਪਹਿਲੇ`),
  tell: words(`জানি, जानकारी दे, જાણ કર, ಮೆಸೇಜ್ ಹಾಕಿ, send$, bhej, भेज, पाठव, পাঠা, அனுப்ப, పంపం, పంపిం, મોકલ, ಕಳಿಸಿ, ಕಳುಹಿಸಿ, അയക്ക, അയയ്ക്ക, ਭੇਜ, call$, phone$, message$, sms$, tell$, inform, let me know, bata$, batana, bata dena, phone kar,
    message kar, फोन, मैसेज, मेसेज, कॉल, बता, खबर, सांगा, कळवा, फोन करून, ফোন, মেসেজ, জানা, কল$, খবর, போன் பண்ண, ஃபோன், போன் பண்ணி, மெசேஜ், சொல்லுங்க, கூப்பிட, தகவல், ఫోన్, మెసేజ్, కాల్, చెప్పండి, తెలియజే, ફોન, મેસેજ, કહેજો, જણાવ, કોલ,
    ಫೋನ್, ಮೆಸೇಜ್, ಹೇಳಿ, ತಿಳಿಸಿ, ಕಾಲ್, ഫോൺ, മെസ്സേജ, മെസേജ, വിളിച്ച്, വിളിക്ക, അറിയിക്ക, പറയണ, ਫੋਨ, ਮੈਸੇਜ, ਸੁਨੇਹਾ, ਦੱਸ ਦੇਣਾ, ਦੱਸ ਦਿ, ਕਾਲ$`),
  again: words(`ಇನ್ನೊಂದ್ಸಲ, ಇನ್ನೊಂದ್ಸಾರಿ, ಇನ್ನೊಂದು ಸರ್ತಿ, again$, once more, one more time, repeat, phir se, fir se, dobara, dubara, ek baar aur, ek bar aur, फिर से, फिर बोल, दोबारा, दुबारा, एक बार और, एक बार फिर, रिपीट, पुन्हा, परत$, परत एकदा,
    আবার, আরেকবার, আর একবার, পুনরায়, மறுபடி, திரும்ப, இன்னொரு தடவை, இன்னொரு முறை, இன்னொருமுறை, மீண்டும், மீண்டு, మళ్ళీ, మళ్లీ, ఇంకోసారి, ఇంకొకసారి, ఇంకొక్కసారి, మరోసారి, మరొకసారి, ఇంకో సారి, ફરી$, ફરીથી, ફરી એક, ફરીવાર, પાછું$,
    ಮತ್ತೆ$, ಮತ್ತೊಮ್ಮೆ, ಇನ್ನೊಮ್ಮೆ, ಇನ್ನೊಂದು ಸಲ, ಇನ್ನೊಂದು ಸಾರಿ, ಇನ್ನೊಂದ್ ಸಲ, ಪುನಃ, ഒന്നുകൂടി, ഒന്നു കൂടി, ഒന്നൂടെ, ഒരിക്കൽ കൂടി, ഒരിക്കൽക്കൂടി, വീണ്ടും, ਦੁਬਾਰਾ, ਫੇਰ ਦੱਸ, ਫੇਰ ਬੋਲ, ਫਿਰ ਤੋਂ, ਇੱਕ ਵਾਰ ਹੋਰ, ਇੱਕ ਵਾਰ ਫੇਰ, ਇੱਕ ਵਾਰੀ ਫੇਰ,
    ਇੱਕ ਵਾਰ ਫਿਰ, ਮੁੜ ਕੇ`),
  unclear: words(`समझ में नही, समझ नई, বুঝতে পারলাম না, புரியலை, అర్థమవలేదు, અર્થ ન સમજ, સમજણ ન, ಅರ್ಥ ಆಗ್ಲಿಲ್ಲ, ಅರ್ಥ ಆಗ್ಲಿಲ್ಲಾ, ಗೊತ್ತಾಗಲಿಲ್ಲ, ಗೊತ್ತಾಗ್ಲಿಲ್ಲ, ਸਮਝ ਨਈਂ, didnt understand, did not understand, didnt get, did not get, didnt hear,
    couldnt hear, could not hear, didnt catch, samajh nahi, samjha nahi, sunai nahi, समझ नही, समझा नही, समझी नही, सुनाई नही, सुना नही, समजल नाही, समजलं नाही, समजले नाही, कळल नाही, कळलं नाही, ऐकू आल, বুঝিনি, বুঝতে পারি, বুঝলাম না,
    শুনতে পাই, புரியல, புரியவில்லை, கேட்கல, கேக்கல, అర్థం కాలేదు, అర్థంకాలేదు, అర్ధం కాలేదు, వినపడలేదు, వినిపించలేదు, સમજાયું નહીં, સમજાયુ નહી, સમજ ન, સમજ્યો નહીં, સંભળાયું નહીં, ಅರ್ಥ ಆಗಲಿಲ್ಲ, ಅರ್ಥವಾಗಲಿಲ್ಲ, ಅರ್ಥ ಆಗಿಲ್ಲ, ಕೇಳಿಸಲಿಲ್ಲ,
    മനസ്സിലായില്ല, മനസിലായില്ല, കേട്ടില്ല, ਸਮਝ ਨਹੀਂ, ਸਮਝ ਨੀ, ਸੁਣਿਆ ਨਹੀਂ, ਸੁਣਾਈ ਨਹੀਂ`),
  order: words(`ಆರ್ಡರ, order$, orders$, aadesh$, adesh$, hukum$, hukm$, आदेश$, आदेशा, आदेशमें, हुक्म, हुकुम, ऑर्डर, आर्डर, ऑर्डरम, আদেশ$, আদেশে, আদেশটা, অর্ডার, রায়ে কী, உத்தரவு, உத்தரவி, உத்தரவை, ஆர்டர், ఉత్తర్వు, ఆర్డర్, ఆదేశ, હુકમ, ઓર્ડર,
    આદેશ$, આદેશમાં, ಆದೇಶ, ಆರ್ಡರ್, ഉത്തരവ, ഓർഡ, ਹੁਕਮ, ਆਰਡਰ, ਆਦੇਸ਼`),
  whatIs: words(`kisko bolte, kisko kehte, kisko kahte, kise kahte, kise bolte, kya bolte, किसको बोलते, किसको कहते, किसे बोलते, কাকে বলে, জিনিসটা কী, জিনিসটা কি, *ன்னா$, *னா$, எதுக்கு சொல்ற, అంటారు, કોને કહે, *ಅಂದ್ರೇನು, *ಂದ್ರೇನು, *ಂದರೇನು,
    ഇന്നു വെച്ചാൽ, എന്നു വെച്ചാൽ, എന്നു വച്ചാൽ, എന്താ സാധനം, ਕਿਹਨੂੰ ਕਹਿੰਦੇ, ਕੀਹਨੂੰ ਕਹਿੰਦੇ, mean$, means$, meaning, what is, whats$, what are, matlab, kya hota, kya hoti, kise kehte, kya cheez, मतलब, क्या होता, क्या होती, क्या होते,
    किसे कहते, क्या चीज, मीनिंग, अर्थ, म्हणजे, মানে, অর্থ, কী জিনিস, কি জিনিস, அர்த்தம், என்றால், னா என்ன, ன்னா என்ன, அப்படின்னா, అంటే, అర్థం, అర్ధం, એટલે, અર્થ, મતલબ, કોને કહેવાય, ಅಂದರೆ, ಅಂದ್ರೆ, ಎಂದರೆ, ಅರ್ಥ, എന്നാൽ, എന്നു പറഞ്ഞാൽ,
    എന്ന് പറഞ്ഞാൽ, എന്നുവെച്ചാൽ, എന്നുവച്ചാൽ, എന്ന് വെച്ചാൽ, അർത്ഥ, അർഥ, ਮਤਲਬ, ਅਰਥ, ਕੀ ਹੁੰਦੀ, ਕੀ ਹੁੰਦਾ, ਕੀ ਹੁੰਦੇ, ਕਿਸਨੂੰ ਕਹਿੰਦੇ, ਕਿਸ ਨੂੰ ਕਹਿੰਦੇ`),
  favour: words(`favour, favor, my side, mere haq, mere hak, mere paksh, mere favour, मेरे हक, मेरे पक्ष, हमारे पक्ष, हमारे हक, मेरी तरफ, मेरे फेवर, माझ्या बाजू, आमच्या बाजू, माझ्या हक्क, আমার পক্ষে, আমাদের পক্ষে, আমার দিকে, எனக்கு சாதக, என் பக்க,
    எங்க பக்க, எனக்கு ஃபேவர், నాకు అనుకూల, మాకు అనుకూల, నా వైపు, మా వైపు, నా పక్షా, મારી તરફેણ, અમારી તરફેણ, મારા પક્ષ, મારી બાજુ, મારી તરફ, ನನ್ನ ಕಡೆ, ನಮ್ಮ ಕಡೆ, ನನ್ನ ಪರ, ನಮ್ಮ ಪರ, എനിക്ക് അനുകൂല, എനിക്കനുകൂല, ഞങ്ങൾക്ക് അനുകൂല,
    എന്റെ ഭാഗ, ਮੇਰੇ ਹੱਕ, ਸਾਡੇ ਹੱਕ, ਮੇਰੇ ਪੱਖ, ਮੇਰੇ ਵੱਲ`),
  step: words(`step$, stage$, procedure, process, comes next, court do next, judge do next, karyavahi, karwai, karvai, कार्रवाई, कार्यवाही, प्रक्रिया, प्रोसेस, स्टेप, कदम, टप्पा, ধাপ, প্রক্রিয়া, கட்ட, நடவடிக்கை, நடைமுறை, ஸ்டெப், దశ, ప్రక్రియ,
    స్టెప్, ప్రొసీజర్, કાર્યવાહી, પ્રક્રિયા, પગલું, સ્ટેપ, ಹಂತ, ಪ್ರಕ್ರಿಯೆ, ಸ್ಟೆಪ್, നടപടി, ഘട്ട, സ്റ്റെപ്പ, ਕਾਰਵਾਈ, ਪ੍ਰਕਿਰਿਆ, ਪੜਾਅ, ਸਟੈੱਪ`),
  courtDoes: words(`court do, judge do, court karega, judge karega, कोर्ट क्या करे, जज क्या करे, कोर्ट काय कर, न्यायाधीश काय कर, কী করবে$, কি করবে$, কী করবেন$, என்ன பண்ணுவாங்க, என்ன செய்வாங்க, என்ன செய்வார், ఏం చేస్త, ఏమి చేస్త, શું કરશે,
    ಏನು ಮಾಡ್ತಾರೆ, ಏನು ಮಾಡುತ್ತಾರೆ, ಏನ್ ಮಾಡ್ತಾರೆ, എന്താ ചെയ്യുക, എന്ത് ചെയ്യും, എന്താണ് ചെയ്യുക, ਕੀ ਕਰੇਗ, ਕੀ ਕਰੂ$`),
  contact: words(`call$, phone, message, sms$, whatsapp, send$, bhej, फोन, मैसेज, मेसेज, कॉल, व्हाट्सएप, भेज, पाठव, कळव, ফোন, মেসেজ, পাঠা, জানি, জানা, போன் பண்ண, ஃபோன், மெசேஜ், அனுப்ப, தகவல், ఫోన్, మెసేజ్, పంపం, పంపిం, తెలియజే, ફોન, મેસેજ, મોકલ,
    જાણ કર, ಫೋನ್, ಮೆಸೇಜ್, ಕಳಿಸಿ, ಕಳುಹಿಸಿ, ತಿಳಿಸಿ, ഫോൺ, മെസ്സേജ, മെസേജ, അയക്ക, അയയ്ക്ക, അറിയിക്ക, ਫੋਨ, ਮੈਸੇਜ, ਸੁਨੇਹਾ, ਭੇਜ`),
  relative: words(`my son, my daughter, my wife, my husband, my brother, my sister, my nephew, my family, bete ko, beti ko, bhai ko, behen ko, biwi ko, patni ko, pati ko, बेटे, बेटी, बेटा, भाई को, भाई के, बहन को, बहू, पत्नी, पति को, बीवी, भतीजे,
    मुलाला, मुलीला, मुलाच्या, मुलीच्या, भावाला, बायको, बहिणीला, नवऱ्याला, ছেলে, মেয়ে, ভাইকে, ভাইয়ের, বোনকে, বউকে, বৌকে, স্ত্রীকে, স্বামীকে, மகனு, மகளு, பையனு, பொண்ணு, தம்பிக்கு, அண்ணனு, மனைவி, புருஷ, கணவரு, தங்கச்சி, అబ్బాయి,
    అమ్మాయి, కొడుకు, కూతురి, కూతురు, తమ్ముడి, అన్నయ్య, అన్నకి, భార్య, భర్త, દીકરા, દીકરી, છોકરા, છોકરી, ભાઈને, પત્ની, ઘરવાળી, બહેનને, ಮಗನ, ಮಗಳ, ತಮ್ಮನ, ಅಣ್ಣನ, ಹೆಂಡತಿ, ಗಂಡನ, മകന, മകനെ, മകൾ, മകളെ, മോന, മോനെ, മോൾ, മോളെ, ഭാര്യ, ഭർത്താ,
    അനിയ, ചേട്ട, ਪੁੱਤ, ਮੁੰਡੇ, ਧੀ$, ਕੁੜੀ, ਭਰਾ ਨੂੰ, ਭਰਾ ਨੂ, ਵਹੁਟੀ, ਘਰਵਾਲੀ, ਪਤਨੀ, ਭਤੀਜੇ`),
  forget: words(`forget, bhool, bhul$, भूल, विसर, ভুলে, மறந்து, மறந்திடு, மறந்துடு, మర్చిపో, మరిచిపో, ભૂલી, ಮರೆತು, ಮರೆತ್, ಮರೀ, മറന്നു, മറക്ക, ਭੁੱਲ`),
  versus: words(`versus, vs$, v$, against$, banam$, बनाम, वर्सेस, वर्सेज, विरुद्ध, বনাম, ভার্সেস, எதிர், வெர்சஸ், వర్సెస్, వర్సస్, వ్యతిరేకంగా, વિરુદ્ધ, વર્સિસ, ವರ್ಸಸ್, ವಿರುದ್ಧ, വേഴ്സസ്, വേഴ്‌സസ്, എതിരെ, ਬਨਾਮ, ਵਰਸਿਜ, ਵਰਸਿਸ`),
} satisfies Record<string, string[]>;

type Idea = keyof typeof IDEAS;

function compile(cue: string): string {
  const inside = cue.startsWith("*");
  const whole = cue.endsWith("$");
  const n = normalize(cue.replace(/^\*|\$$/g, ""));
  // " word" matches the start of a word, " word " the whole word, "word " an ending.
  return (inside ? n.trimStart() : n).replace(/ $/, whole ? " " : "");
}

const COMPILED = Object.fromEntries(
  Object.entries(IDEAS).map(([idea, list]) => [
    idea,
    [...new Set(list.map(compile))].filter((w) => w.trim()),
  ]),
) as Record<Idea, string[]>;

// "Aadesh Kumar", "Hukam Singh", "Jeet Singh": a word before a surname is a name, not a question.
const SURNAMES = /\S+ (?=(?:singh|kumar|kumari|devi|lal|prasad|yadav|sharma|verma|patel|kaur|khan|सिंह|सिंग|कुमार|कुमारी|देवी|लाल|प्रसाद|यादव|शर्मा|वर्मा|पटेल|पाटील|कौर|खान|সিং|সিংহ|কুমার|দেবী|দাস|খান|குமார்|சிங்|కుమార్|సింగ్|రెడ్డి|రావు|કુમાર|સિંહ|પટેલ|શાહ|ಕುಮಾರ್|ಸಿಂಗ್|ಗೌಡ|കുമാർ|സിംഗ്|നായർ|ਸਿੰਘ|ਕੁਮਾਰ|ਕੌਰ) )/gu;

/** The text without words that are part of a person's name; empty for "X versus Y". */
export function withoutNames(text: string): string {
  const n = normalize(text);
  return COMPILED.versus.some((cue) => n.includes(cue)) ? "" : n.replace(SURNAMES, "");
}

export type CueIntent = Extract<Intent, "legal_help" | "advice" | "hearing_day" | "remind" | "repeat" | "explain_order" | "ask_meaning" | "ask_journey" | "ask_last" | "ask_next_step" | "ask_next_date">;

/** Is someone else in the family mentioned? ("mere bete ko bhi") */
export function mentionsRelative(text: string): boolean {
  const n = normalize(text);
  return COMPILED.relative.some((cue) => n.includes(cue));
}

/** What a question is about, from the ideas in it; undefined when they do not add up to one. */
/** Telling a win that already happened (not asking about one). */
const WON = /\b(i|we) (have |had )?won\b|\bwon (the|my|our) case\b|\b(ruled|decided|favou?red) in (my|our) favou?r\b|\bhas favou?red\b|\bjeet (gaya|gaye|gayi|gai)\b|जीत (गया|गए|गई|गये)|पक्ष में फ़?फैसला (आया|हुआ|हो गया)/i;

export function intentFromCues(text: string, asksTerm: boolean): CueIntent | undefined {
  const n = withoutNames(text);
  const has = (...ideas: Idea[]) => ideas.every((i) => COMPILED[i].some((cue) => n.includes(cue)));
  // "X versus Y" names a case, whatever else the names happen to contain.
  if (!n) return undefined;

  if (has("lawyer") && (has("free") || has("noMoney"))) return "legal_help";
  if (has("law", "free")) return "legal_help";
  if (has("whatIs") && asksTerm) return "ask_meaning";
  // Practical before advice: "what should I bring?"
  if (has("bring") && (has("paper") || has("what"))) return "hearing_day";
  if (has("room")) return "hearing_day";
  // "What will the court do next?" is about procedure; "what should I do?" is advice.
  if (has("after", "courtDoes") && !has("win") && !has("settle")) return "ask_next_step";
  // "Will I win?" asks for advice; "I have won, the judge favoured me" tells
  // what already happened, and is not an advice question.
  if (((has("win") || has("favour")) && !WON.test(text)) || has("settle") || has("should") || has("change", "lawyer")) return "advice";
  if (has("remind") || (has("tell") && (has("before") || has("forget"))) || has("contact", "relative")) return "remind";
  if (has("unclear") && !has("order")) return "repeat";
  // "When do I have to come again?" is a date, not "say it again".
  if (has("again") && !has("when")) return "repeat";
  if (has("order")) return "explain_order";
  if (has("howLong") || has("when", "finish")) return "ask_journey";
  if (has("previous") && (has("happened") || (has("what") && !has("willHappen")))) return "ask_last";
  if (has("when") && (has("court") || has("go"))) return "ask_next_date";
  if (has("after", "willHappen") || has("after", "step")) return "ask_next_step";
  if (has("next", "court") && !has("willHappen")) return "ask_next_date";
  return undefined;
}
