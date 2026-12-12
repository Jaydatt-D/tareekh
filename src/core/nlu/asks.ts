// Questions that are not a case search, in ten languages:
//   - "who are you", "who built you" (about);
//   - "what can you do" (help);
//   - a fact from the open case's record: the judge, the lawyers, the court
//     number, the case number, the filing date, the parties;
//   - "how do I find my case / my CNR" (find_case_help);
//   - "search by name" (find_by_name).
//
// Without these, "judge kaun hai" or "what can you do?" were searched for as
// a case and answered "case not found".
//
// A cue matches the start of a word (Indian languages add endings); a cue
// ending in "$" must be the whole word. Phrases (with a space) must appear
// as whole words.

import type { CaseFact } from "@/core/domain/types";
import { normalize } from "@/core/nlu/cues";

const list = (s: string) => s.split(/\s*[,\n]\s*/).map((w) => w.trim()).filter(Boolean);

/** Does any word of the text start with one of the cues (or equal it, for "$" cues)? */
function anyWord(text: string, cues: string[]): boolean {
  const words = normalize(text).trim().split(" ");
  const n = normalize(text);
  return cues.some((c) => {
    // A phrase: whole words in Latin script ("who are you" is not "who are
    // your lawyers"); from the start of a word in the Indian scripts, which
    // add endings ("ఎలా కనుక్కో" also matches "ఎలా కనుక్కోవాలి"). "$": whole.
    if (c.includes(" ")) {
      const whole = c.endsWith("$") || /^[\x00-\x7F]+$/.test(c);
      const cue = normalize(c.replace(/\$$/, ""));
      return whole ? n.includes(cue) : n.includes(` ${cue.trim()}`);
    }
    const whole = c.endsWith("$");
    const cue = normalize(whole ? c.slice(0, -1) : c).trim();
    return words.some((w) => (whole ? w === cue : w.startsWith(cue)));
  });
}

// Who, and name. Not "which" ("which day do I come to court" is a date question).
const WHO = list(`who$, whose$, name$, kaun$, kon$, naam$, nam$, कौन, नाम$, नाम, कोण$, कोण आहे, कोण आहेत, नाव$, कोणाच, কে$, কার$, নাম, যার$, யார், பெயர், பேர், ఎవరు, పేరు, કોણ, નામ, ಯಾರು, ಹೆಸರು, ആര്, ആരാ, പേര്, ਕੌਣ, ਨਾਮ, ਨਾਂ$`);
/** "Which court", only with the court: "which court is my case in". */
const WHICH = list(`which$, kaunsa$, kaunsi$, konsa$, kis$, कौनसा, कौनसी, कौन सा, कौन सी, किस$, कोणत्या कोर्ट, কোন$, எந்த, ఏ$, ఏది, કયા, કઈ, કયું, ಯಾವ, ഏത്, ഏതാ, ਕਿਹੜ`);
/** A day, a time, reminders, fees, what happens next: not a fact from the record. */
const NOT_FACT = list(`day$, days$, time$, baje, din$, दिन, दिवस, दिवशी, बजे, वाजता, দিন, কটায়, நாள், மணி, రోజు, గంటల, દિવસ, વાગ્ય, વાગે, ದಿನ, ಗಂಟೆ, ദിവസ, മണി, ਦਿਨ, ਵਜੇ, fee, fees, फीस, फी$, ফি$, கட்டண, ఫీజు, ફી$, ಶುಲ್ಕ, ഫീസ്, ਫੀਸ, free$, muft, मुफ्त, मुफ़्त, मोफत, বিনামূল্যে, இலவச, ఉచిత, મફત, ಉಚಿತ, സൗജന്യ, ਮੁਫ਼ਤ, ਮੁਫਤ, sarkar, sarkari, सरकार, সরকার, அரசு, ప్రభుత్వ, સરકાર, ಸರ್ಕಾರ, സർക്കാർ, ਸਰਕਾਰ, message, मैसेज, মেসেজ, மெசேஜ், మెసేజ్, મેસેજ, ಮೆಸೇಜ್, മെസേജ്, ਮੈਸੇਜ, phone$, फोन, फ़ोन, ফোন, போன், ఫోన్, ફોન, ಫೋನ್, ഫോൺ, ਫ਼ੋਨ, ਫੋਨ, after$, next$, baad, बाद, नंतर, पुढे, পরে, பிறகு, తర్వాత, પછી, ನಂತರ, ശേഷം, ਬਾਅਦ, process, प्रक्रिया, कार्यवाही, প্রক্রিয়া, நடைமுறை, ప్రక్రియ, કાર્યવાહી, ಪ್ರಕ್ರಿಯೆ, നടപടി, ਕਾਰਵਾਈ`);

const JUDGE = list(`judge, jaj$, jaj sahab, magistrate, जज, न्यायाधीश, न्यायमूर्ति, मजिस्ट्रेट, मैजिस्ट्रेट, न्यायाधीशां, বিচারক, জজ, ম্যাজিস্ট্রেট, நீதிபதி, ஜட்ஜ், மாஜிஸ்ட்ரேட், న్యాయమూర్తి, జడ్జి, జడ్జ్, మేజిస్ట్రేట్, જજ, ન્યાયાધીશ, મેજિસ્ટ્રેટ, ನ್ಯಾಯಾಧೀಶ, ಜಡ್ಜ್, ಜಡ್ಜಿ, ಮ್ಯಾಜಿಸ್ಟ್ರೇಟ್, ജഡ്ജി, ജഡ്ജ്, ന്യായാധിപ, മജിസ്ട്രേറ്റ്, ਜੱਜ, ਜਜ$, ਮੈਜਿਸਟ੍ਰੇਟ`);
const LAWYER = list(`lawyer, advocate, vakil, vakeel, counsel, वकील, वकिल, अधिवक्ता, एडवोकेट, ॲडव्होकेट, लॉयर, উকিল, আইনজীবী, অ্যাডভোকেট, வக்கீல், வழக்கறிஞர், லாயர், లాయర్, న్యాయవాది, వకీల్, వకీలు, అడ్వకేట్, વકીલ, ವಕೀಲ, ಲಾಯರ್, വക്കീൽ, വക്കീ, അഭിഭാഷക, ലോയർ, ਵਕੀਲ`);
const NUMBER = list(`number, no$, nambar$, numbar$, नंबर, नम्बर, क्रमांक, সংখ্যা, নম্বর, নং$, எண், நம்பர், నంబర్, సంఖ్య, నెంబర్, નંબર, ક્રમાંક, ಸಂಖ್ಯೆ, ನಂಬರ್, നമ്പർ, ਨੰਬਰ`);
const COURT = list(`court, courtroom, room$, hall$, kort$, adalat, kamra, kamre, कोर्ट, अदालत, कमरा, कमरे, न्यायालय, हॉल, কোর্ট, আদালত, এজলাস, நீதிமன்ற, கோர்ட், அறை, కోర్టు, న్యాయస్థాన, హాల్, గది, કોર્ટ, અદાલત, રૂમ, ન્યાયાલય, ಕೋರ್ಟ್, ನ್ಯಾಯಾಲಯ, ಹಾಲ್, ಕೊಠಡಿ, കോടതി, ഹാൾ, മുറി, ਕੋਰਟ, ਅਦਾਲਤ, ਕਮਰ`);
const CASE = list(`case, kes$, mamla, mamle, mukadma, मामला, मामले, केस, मुकदमा, मुकदमे, मुकद्दमा, दावा, खटला, কেস, মামলা, வழக்கு, கேஸ், కేసు, કેસ, ಕೇಸ್, ಕೇಸು, ಪ್ರಕರಣ, കേസ്, കേസി, ਕੇਸ, ਮੁਕੱਦਮ, ਮਾਮਲ`);
const CNR = list(`cnr, सीएनआर, सी एन आर, সিএনআর, சிஎன்ஆர், సిఎన్ఆర్, સીએનઆર, ಸಿಎನ್ಆರ್, സിഎൻആർ, ਸੀਐਨਆਰ`);
const FILED = list(`file, filed, filing, daayar, dayar, darj$, दर्ज, दायर, फाइल, फ़ाइल, दाखल, দায়ের, দাখিল, ফাইল, தாக்கல், பதிவு, దాఖలు, ఫైల్, દાખલ, ફાઇલ, ದಾಖಲ, ಫೈಲ್, ഫയൽ, ഫയല്, ਦਾਇਰ, ਦਰਜ, ਫਾਈਲ`);
const WHEN = list(`when$, kab$, kis din, कब$, कधी, কবে, எப்போது, எப்ப$, ఎప్పుడు, ક્યારે, ಯಾವಾಗ, എപ്പോൾ, എന്നാ, ਕਦੋਂ, date$, tareekh, tarikh, तारीख, তারিখ, தேதி, తేదీ, તારીખ, ದಿನಾಂಕ, തീയതി, ਤਾਰੀਖ`);
const PARTIES = list(`parties, party$, other side, opposite party, dusri party, doosri party, samne wala, saamne wali, पक्ष, पक्षकार, पार्टी, दूसरी पार्टी, सामने वाला, विरोधी, প্রতিপক্ষ, পক্ষ, অন্য পক্ষ, எதிர் தரப்பு, தரப்பு, ప్రతివాది, పక్ష, అవతలి, સામેવાળ, પક્ષ, ಎದುರು, ಪಕ್ಷ, എതിർകക്ഷി, കക്ഷി, ਦੂਜੀ ਧਿਰ, ਧਿਰ`);
const BETWEEN = list(`kiske beech, kiske bich, kiske khilaf, kiske against, between whom, against whom, who is it against, who are the parties, किसके बीच, किसके खिलाफ, किसके ख़िलाफ़, कोणाविरुद्ध, कोणामध्ये, কার বিরুদ্ধে, কাদের মধ্যে, யாருக்கும் யாருக்கும், யாருக்கு எதிராக, ఎవరి మధ్య, ఎవరిపై, કોની વચ્ચે, કોની સામે, ಯಾರ ನಡುವೆ, ಯಾರ ವಿರುದ್ಧ, ആർക്കെതിരെ, ആരൊക്കെ തമ്മിൽ, ਕਿਸ ਦੇ ਵਿਚਕਾਰ, ਕਿਸ ਦੇ ਖ਼ਿਲਾਫ਼, ਕਿਸ ਦੇ ਖਿਲਾਫ`);

/** "Who are you", "who built you". */
const ABOUT = list(`who built you, who made you, who created you, who developed you, who are you, what are you, what is tareekh, your name, tum kaun ho, aap kaun ho, aap kaun hain, tumhe kisne banaya, aapko kisne banaya, kisne banaya, tumhara naam, aapka naam, तुम कौन हो, आप कौन हो, आप कौन हैं, तुम्हें किसने, आपको किसने, किसने बनाया, तुम्हारा नाम, आपका नाम, तू कोण, तुम्ही कोण, तुम्हाला कोणी, कोणी बनवले, कोणी तयार केले, तुमचे नाव, তুমি কে, আপনি কে, তোমাকে কে, আপনাকে কে, কে বানিয়েছে, কে তৈরি করেছে, তোমার নাম, আপনার নাম, நீ யார், நீங்கள் யார், நீங்க யார், உன்னை யார், உங்களை யார், யார் உருவாக்க, உன் பெயர், உங்கள் பெயர், నువ్వు ఎవరు, మీరు ఎవరు, నిన్ను ఎవరు, మిమ్మల్ని ఎవరు, ఎవరు తయారు, నీ పేరు, మీ పేరు, તું કોણ, તમે કોણ, તને કોણે, તમને કોણે, કોણે બનાવ, તમારું નામ, ನೀನು ಯಾರು, ನೀವು ಯಾರು, ನಿನ್ನನ್ನು ಯಾರು, ನಿಮ್ಮನ್ನು ಯಾರು, ಯಾರು ತಯಾರಿಸ, ನಿಮ್ಮ ಹೆಸರು, നീ ആരാണ്, നിങ്ങൾ ആരാണ്, നിന്നെ ആര്, നിങ്ങളെ ആര്, ആരാണ് ഉണ്ടാക്കിയത്, നിന്റെ പേര്, നിങ്ങളുടെ പേര്, ਤੁਸੀਂ ਕੌਣ, ਤੂੰ ਕੌਣ, ਤੁਹਾਨੂੰ ਕਿਸ, ਕਿਸ ਨੇ ਬਣਾਇਆ, ਕਿਸਨੇ ਬਣਾਇਆ, ਤੁਹਾਡਾ ਨਾਮ`);

/** "What can you do": always with "you", so "what can I do" stays an advice question. */
const CAN_DO = list(`what can you do, what do you do, what can i ask you, what can i ask, how can you help, how do you help, how does this work, how do you work, what are you for, kya kar sakte ho, kya kar sakti ho, aap kya kar sakte, tum kya kar sakte, kya kya kar sakte, kya puch sakta, kya pooch sakta, kya puch sakti, kaise madad karoge, kaise madad kar sakte, क्या कर सकते हो, क्या कर सकती हो, आप क्या कर सकते, तुम क्या कर सकते, क्या क्या कर सकते, क्या पूछ सकता, क्या पूछ सकती, कैसे मदद करोगे, कैसे मदद कर सकते, तुम्ही काय करू शकता, तू काय करू शकतोस, तुम्ही काय करता, काय विचारू शकतो, काय विचारू शकते, তুমি কী করতে পারো, আপনি কী করতে পারেন, আমি কী জিজ্ঞেস করতে পারি, কীভাবে সাহায্য করবে, நீ என்ன செய்ய முடியும், நீங்கள் என்ன செய்ய முடியும், நீங்க என்ன பண்ணுவீங்க, என்ன கேட்கலாம், எப்படி உதவுவீர்கள், నువ్వు ఏం చేయగలవు, మీరు ఏం చేయగలరు, మీరు ఏమి చేయగలరు, ఏం అడగవచ్చు, ఎలా సహాయం చేస్తారు, તમે શું કરી શકો, તું શું કરી શકે, શું પૂછી શકું, કેવી રીતે મદદ કરશો, ನೀನು ಏನು ಮಾಡಬಲ್ಲೆ, ನೀವು ಏನು ಮಾಡಬಲ್ಲಿರಿ, ನೀವು ಏನು ಮಾಡಬಹುದು, ಏನು ಕೇಳಬಹುದು, ಹೇಗೆ ಸಹಾಯ ಮಾಡುತ್ತೀರಿ, നിനക്ക് എന്ത് ചെയ്യാൻ കഴിയും, നിങ്ങൾക്ക് എന്ത് ചെയ്യാൻ കഴിയും, എന്തൊക്കെ ചോദിക്കാം, എന്ത് ചോദിക്കാം, എങ്ങനെ സഹായിക്കും, ਤੁਸੀਂ ਕੀ ਕਰ ਸਕਦੇ, ਤੂੰ ਕੀ ਕਰ ਸਕਦਾ, ਕੀ ਪੁੱਛ ਸਕਦਾ, ਕੀ ਪੁੱਛ ਸਕਦੀ, ਕਿਵੇਂ ਮਦਦ ਕਰੋਗੇ`);

/** How to find it: "how", "where", "I don't know / don't have", "lost". */
const FIND = list(`how do i find, how can i find, how to find, how will i find, how do i get, where do i find, where can i find, where is my, where is the, where will i, i don't have, i dont have, i do not have, don't know my, dont know my, do not know my, lost my, find my case, check my case, kaise pata, kaise dhundh, kaise milega, kaise milegi, kaise nikal, kahan milega, kahan milegi, kahan likha, kaha likha, nahi pata, pata nahi, nahi maloom, malum nahi, mere paas nahi, mere pas nahi, kho gaya, kho gayi, कैसे पता, कैसे ढूंढ, कैसे ढूँढ, कैसे मिलेगा, कैसे मिलेगी, कहाँ मिलेगा, कहां मिलेगा, कहाँ मिलेगी, कहां मिलेगी, कहाँ लिखा, कहां लिखा, पता नहीं, नहीं पता, मालूम नहीं, मेरे पास नहीं, खो गया, खो गई, कसा शोधू, कसे शोधू, कसा शोधायचा, कुठे मिळेल, कुठे लिहिलेला, कुठे असतो, माहित नाही, माहिती नाही, माझ्याकडे नाही, हरवला, কীভাবে খুঁজব, কিভাবে খুঁজব, কীভাবে পাব, কোথায় পাব, কোথায় লেখা, জানি না, আমার কাছে নেই, হারিয়ে, எப்படி கண்டுபிடி, எப்படி தெரிஞ்சுக்க, எங்கே கிடைக்கும், எங்க கிடைக்கும், எங்கே இருக்கும், எங்கே எழுதி, தெரியாது, என்னிடம் இல்லை, என்கிட்ட இல்ல, தொலைந்து, ఎలా కనుక్కో, ఎలా తెలుసుకో, ఎక్కడ దొరుకు, ఎక్కడ ఉంటుంది, ఎక్కడ రాసి, తెలియదు, నా దగ్గర లేదు, పోయింది, કેવી રીતે શોધ, કેવી રીતે ખબર, ક્યાં મળશે, ક્યાં લખેલ, ખબર નથી, મારી પાસે નથી, ખોવાઈ, ಹೇಗೆ ಹುಡುಕ, ಹೇಗೆ ತಿಳಿಯ, ಎಲ್ಲಿ ಸಿಗುತ್ತ, ಎಲ್ಲಿ ಇರುತ್ತ, ಎಲ್ಲಿ ಬರೆದ, ಗೊತ್ತಿಲ್ಲ, ನನ್ನ ಬಳಿ ಇಲ್ಲ, ಕಳೆದು, എങ്ങനെ കണ്ടെത്ത, എങ്ങനെ അറിയ, എവിടെ കിട്ടും, എവിടെ എഴുതിയ, അറിയില്ല, എന്റെ കയ്യിൽ ഇല്ല, എന്റെ കൈയിൽ ഇല്ല, നഷ്ടപ്പെട്ടു, ਕਿਵੇਂ ਲੱਭ, ਕਿਵੇਂ ਪਤਾ, ਕਿੱਥੇ ਮਿਲੇਗ, ਕਿੱਥੇ ਲਿਖਿਆ, ਪਤਾ ਨਹੀਂ, ਮੇਰੇ ਕੋਲ ਨਹੀਂ, ਗੁਆਚ`);
/** "Case number nahi hai": only with the number itself, never a date ("lakshat rahat nahi"). */
const NOT_HAVE = list(`nahi hai$, nahin hai$, nahi he$, नहीं है$, नाही$, নেই$, இல்லை$, లేదు$, નથી$, ಇಲ್ಲ$, ഇല്ല$, ਨਹੀਂ ਹੈ$`);
const PAPER_WORDS = list(`paper, kagaz, kaagaz, kagaj, कागज, काग़ज़, कागद, কাগজ, காகித, பேப்பர், కాగితం, పేపర్, કાગળ, ಕಾಗದ, ಪೇಪರ್, കടലാസ്, പേപ്പർ, ਕਾਗਜ਼, ਕਾਗਜ`);

/** "Search by name": the hook for a name search (eCourts party search, when set up). */
const BY_NAME = list(`search by name, find by name, search with name, look up by name, by party name, naam se dhundo, naam se dhoondo, naam se khojo, naam se search, naam se pata, नाम से ढूंढ, नाम से ढूँढ, नाम से खोज, नाम से सर्च, नाम से पता, नावाने शोध, नावावरून शोध, নাম দিয়ে খুঁজ, নামে খুঁজ, பெயரால் தேட, பெயர் வைத்து தேட, பெயரை வைத்து, పేరుతో వెతక, పేరు ద్వారా వెతక, નામથી શોધ, નામ પરથી શોધ, ಹೆಸರಿನಿಂದ ಹುಡುಕ, ಹೆಸರಿನ ಮೂಲಕ ಹುಡುಕ, പേര് വെച്ച് തിരയ, പേരിൽ തിരയ, ਨਾਮ ਨਾਲ ਲੱਭ, ਨਾਂ ਨਾਲ ਲੱਭ`);

export const asksAbout = (text: string) => anyWord(text, ABOUT);
export const asksWhatYouCanDo = (text: string) => anyWord(text, CAN_DO);
export const asksFindByName = (text: string) => anyWord(text, BY_NAME);

const HEARING_DATE = list(`date, hearing, tareekh, tarikh, tareek, peshi, sunwai, तारीख, तारीख़, पेशी, सुनवाई, तारखे, सुनावणी, তারিখ, শুনানি, தேதி, விசாரணை, తేదీ, విచారణ, તારીખ, સુનાવણી, ದಿನಾಂಕ, ವಿಚಾರಣೆ, തീയതി, വിചാരണ, ਤਾਰੀਖ, ਸੁਣਵਾਈ`);

/** "How do I find my case / my CNR / my case number", "I don't have the case number", "how do I find my hearing date". */
export function asksFindCase(text: string): boolean {
  const number = anyWord(text, CNR) || (anyWord(text, CASE) && anyWord(text, NUMBER));
  if (anyWord(text, NOT_HAVE) && number && !anyWord(text, NOT_FACT)) return true;
  if (!anyWord(text, FIND)) return false;
  return number || anyWord(text, CASE) || anyWord(text, HEARING_DATE) || (anyWord(text, NUMBER) && anyWord(text, PAPER_WORDS));
}

/** "How do I find my next hearing date": with a case open, that is the next-date question. */
export const asksAboutDate = (text: string) => anyWord(text, HEARING_DATE) && !anyWord(text, CNR);

/** Which fact of the open case is asked for, if any. */
export function factAsked(text: string): CaseFact | undefined {
  if (anyWord(text, NOT_FACT)) return undefined;
  const who = anyWord(text, WHO);
  if (anyWord(text, JUDGE) && who) return "judge";
  if (anyWord(text, LAWYER) && who) return "lawyer";
  if (anyWord(text, FILED) && anyWord(text, WHEN) && anyWord(text, CASE)) return "filed";
  if (anyWord(text, CNR) || (anyWord(text, CASE) && anyWord(text, NUMBER))) return "case_number";
  if (anyWord(text, COURT) && (anyWord(text, NUMBER) || who || anyWord(text, WHICH))) return "court";
  if (anyWord(text, BETWEEN) || (anyWord(text, PARTIES) && who)) return "parties";
  return undefined;
}

// A reply that starts with "no" carries a correction ("nahi, Ramesh Patel
// versus Mahesh Shah"): the "no" is not part of the names.
const LEADING_NO = /^\s*(?:(?:nahi|nahin|nai|na|no|nope|not|nahi ji|galat|wrong|नहीं|नही|ना|न|ग़लत|गलत|नाही|না|ভুল|இல்லை|இல்ல|தவறு|కాదు|లేదు|ના|નહીં|ખોટું|ಇಲ್ಲ|ಅಲ್ಲ|അല്ല|ഇല്ല|ਨਹੀਂ|ਨਾ|ਗਲਤ|ਗ਼ਲਤ)(?:\s+(?:ji|जी|sir|bhai|bhaiya|sahab))?)(?=[\s,.!।]|$)[\s,.!।]*/iu;

/** The words without a leading "no" ("nahi, Ramesh Patel vs Mahesh Shah" → "Ramesh Patel vs Mahesh Shah"). */
export function withoutLeadingNo(text: string): string {
  let t = text;
  // "Nahi nahi, …"
  for (let i = 0; i < 3 && LEADING_NO.test(t); i++) t = t.replace(LEADING_NO, "");
  return t.trim() || text;
}
