// Rule-based understanding. Runs on every turn, with or without an LLM:
//   - without a key it is the whole understanding step;
//   - with a key it is the guard: yes/no, CNRs, phone numbers, advice
//     requests and follow-up questions are decided by rules first, because
//     they must be exact.

import type { DialogueStage, Intent, Lang, Slots, Understanding } from "@/core/domain/types";
import { cnrFromSpeech, phoneFromSpeech } from "@/core/cnr/cnr";
import { TERM_WORDS } from "@/core/lexicon/stages";
import type { StageCode } from "@/core/domain/types";
import { intentFromCues, mentionsRelative, normalize as norm, withoutNames } from "@/core/nlu/cues";
import { stopRemindersCommand } from "@/core/nlu/commands";
import { soundsLikeUpdate, wantsToUpdate } from "@/core/diary/parse";
import { ruleAsked } from "@/core/rules/topics";
import { asksAbout, asksFindByName, asksFindCase, asksWhatYouCanDo, factAsked } from "@/core/nlu/asks";

function has(text: string, phrases: string[]): boolean {
  const n = norm(text);
  return phrases.some((p) => n.includes(norm(p)));
}

const YES = ["haan", "han", "haa", "ha", "ji haan", "ji", "sahi", "sahi hai", "theek", "thik", "yes", "yeah", "yep", "yup", "correct", "right", "ok", "okay", "bilkul", "हाँ", "हां", "हा", "जी", "जी हाँ", "सही", "ठीक", "बिल्कुल", "हो", "होय", "बरोबर", "हाँ जी", "হ্যাঁ", "হ্যা", "ঠিক", "আচ্ছা", "ঠিক আছে", "ஆம்", "ஆமாம்", "ஆமா", "சரி", "aam", "aamaa", "sari", "seri", "అవును", "ఔను", "సరే", "હા", "હા જી", "બરાબર", "સાચું", "ಹೌದು", "ಸರಿ", "അതെ", "ശരി", "ശരിയാണ്", "ਹਾਂ", "ਹਾਂ ਜੀ", "ਠੀਕ", "ਠੀਕ ਹੈ"];
const NO = ["nahi", "nahin", "nai", "na", "no", "nope", "galat", "wrong", "not", "नहीं", "नही", "ना", "गलत", "ग़लत", "नाही", "না", "ভুল", "இல்லை", "இல்ல", "illai", "illa", "தவறு", "thappu", "కాదు", "లేదు", "వద్దు", "ના", "નહીં", "ખોટું", "ಇಲ್ಲ", "ಅಲ್ಲ", "ಬೇಡ", "അല്ല", "ഇല്ല", "വേണ്ട", "ਨਹੀਂ", "ਨਾ", "ਗਲਤ", "ਗ਼ਲਤ"];
const ADVICE = [
  "kya karun", "kya karu", "kya karoon", "kya karna chahiye", "kya karna hai", "jeetunga", "jeet jaunga", "jeetenge", "harunga", "haar jaunga", "salah", "advice", "should i", "will i win", "what should", "kaun sa vakil", "vakil badal", "lawyer change", "kitna paisa", "settle karun", "chances",
  "क्या करूँ", "क्या करूं", "क्या करू", "क्या करना चाहिए", "जीतूंगा", "जीतूँगा", "जीत जाऊँगा", "हार जाऊँगा", "सलाह", "वकील बदल", "कितना पैसा",
  // As speech-to-text writes them: feminine forms, and English words in Devanagari.
  "जीतूंगी", "जीत जाऊंगी", "जीत जाउंगा", "जीत जाउंगी", "जीतेंगे", "जीत पाऊंगा", "जीत पाऊंगी", "हार जाऊंगी", "केस जीत", "एडवाइस", "चांस",
  "काय करू", "काय करावे", "जिंकेन", "सल्ला", "কী করব", "কি করব", "জিতব", "পরামর্শ", "என்ன செய்வது", "என்ன செய்ய", "ஜெயிப்பேன்", "ஆலோசனை",
  "ఏం చేయాలి", "గెలుస్తానా", "సలహా", "શું કરું", "શું કરવું", "જીતીશ", "સલાહ", "ಏನು ಮಾಡಲಿ", "ಏನು ಮಾಡಬೇಕು", "ಗೆಲ್ಲುತ್ತೇನಾ", "ಸಲಹೆ", "എന്ത് ചെയ്യണം", "ജയിക്കുമോ", "ഉപദേശം", "ਕੀ ਕਰਾਂ", "ਕੀ ਕਰਨਾ ਚਾਹੀਦਾ", "ਜਿੱਤਾਂਗਾ", "ਸਲਾਹ",
];
const LEGAL_HELP = ["legal help", "legal aid", "free lawyer", "free vakil", "muft vakil", "kanooni madad", "kanuni madad", "मुफ़्त वकील", "मुफ्त वकील", "क़ानूनी मदद", "कानूनी मदद", "कायदेशीर मदत", "আইনি সাহায্য", "சட்ட உதவி", "15100", "tele law", "tele-law", "dlsa", "న్యాయ సహాయం", "કાનૂની મદદ", "ಕಾನೂನು ನೆರವು", "നിയമസഹായം", "നിയമ സഹായം", "ਕਾਨੂੰਨੀ ਮਦਦ"];
const REMIND = ["yaad", "remind", "reminder", "yaad dila", "याद", "रिमाइंडर", "रिमाइंड", "आठवण", "মনে করিয়ে", "রিমাইন্ডার", "நினைவூட்டு", "நினைவூட்டல்", "alert", "bata dena", "batana", "గుర్తు", "గుర్తుచేయండి", "గుర్తు చేయండి", "યાદ", "ನೆನಪು", "ನೆನಪಿಸಿ", "ഓർമ്മിപ്പിക്കൂ", "ഓർമ്മിപ്പിക്കണം", "ഓർമ്മ", "ਯਾਦ"];
const GREET = ["hi", "hello", "hey", "namaste", "namaskar", "start", "नमस्ते", "नमस्कार", "हेलो", "নমস্কার", "হ্যালো", "வணக்கம்", "vanakkam", "good morning", "నమస్కారం", "નમસ્તે", "ನಮಸ್ಕಾರ", "നമസ്കാരം", "ਨਮਸਤੇ", "ਸਤ", "ਸ੍ਰੀ", "ਅਕਾਲ"];
const REPEAT = ["phir se", "fir se", "dobara", "repeat", "again", "say again", "फिर से", "दोबारा", "पुन्हा", "আবার", "மீண்டும்", "once more", "మళ్ళీ", "ફરી", "ಮತ್ತೆ", "വീണ്ടും", "ਦੁਬਾਰਾ", "ਫਿਰ ਤੋਂ"];
const NEXT_DATE = ["agli tareekh", "agli tarikh", "next date", "next hearing", "kab hai", "tareekh kab", "date kab", "अगली तारीख", "अगली तारीख़", "तारीख कब", "कब है", "पुढची तारीख", "तारीख कधी", "পরের তারিখ", "কবে", "அடுத்த தேதி", "எப்போது", "తదుపరి తేదీ", "ఎప్పుడు", "આગળની તારીખ", "ક્યારે", "ಮುಂದಿನ ದಿನಾಂಕ", "ಯಾವಾಗ", "അടുത്ത തീയതി", "എപ്പോൾ", "ਅਗਲੀ ਤਾਰੀਖ਼", "ਅਗਲੀ ਤਾਰੀਖ", "ਕਦੋਂ"];
const LAST = ["pichli baar", "pichhli baar", "last time", "last hearing", "kya hua", "पिछली बार", "क्या हुआ", "मागच्या वेळी", "काय झाले", "গতবার", "কী হয়েছিল", "கடந்த முறை", "என்ன நடந்தது", "పోయిన సారి", "గత సారి", "ఏం జరిగింది", "ગઈ વખતે", "શું થયું", "ಹಿಂದಿನ ಬಾರಿ", "ಏನಾಯಿತು", "കഴിഞ്ഞ തവണ", "എന്ത് നടന്നു", "ਪਿਛਲੀ ਵਾਰ", "ਕੀ ਹੋਇਆ"];
const NEXT_STEP = ["aage kya", "aage kya hoga", "next kya", "what happens next", "what next", "ab kya hoga", "आगे क्या", "अब क्या होगा", "पुढे काय", "এরপর কী", "এর পর কী", "அடுத்து என்ன", "తర్వాత ఏమిటి", "తర్వాత ఏం", "આગળ શું", "હવે શું", "ಮುಂದೆ ಏನು", "ഇനി എന്ത്", "ਅੱਗੇ ਕੀ"];
const MEANING = ["matlab", "meaning", "kya hota hai", "what is", "what does", "मतलब", "मीनिंग", "अर्थ", "क्या होता है", "म्हणजे काय", "মানে", "অর্থ", "அர்த்தம்", "என்றால் என்ன", "అంటే ఏమిటి", "అర్థం", "એટલે શું", "અર્થ", "મતલબ", "ಅಂದರೆ ಏನು", "ಅರ್ಥ", "എന്നാൽ എന്ത്", "അർത്ഥം", "ਮਤਲਬ", "ਅਰਥ"];
const JOURNEY = ["kitna bacha", "kab khatam", "kahan tak", "how long", "which stage", "kis stage", "kab tak chalega", "कितना बचा", "कब ख़त्म", "कब खत्म", "कहाँ तक", "किती बाकी", "কত দিন", "কোন পর্যায়", "কোন পর্যায়ে", "পর্যায়ে", "எவ்வளவு நாள்", "எந்த கட்டம்", "எந்த கட்டத்தில்", "ఏ దశ", "ఏ దశలో", "ఎంత కాలం", "કયા પગથિયે", "કેટલો સમય", "ಯಾವ ಹಂತ", "ಯಾವ ಹಂತದಲ್ಲಿದೆ", "ಎಷ್ಟು ಸಮಯ", "ഏത് ഘട്ടം", "ഏത് ഘട്ടത്തിലാണ്", "എത്ര കാലം", "ਕਿਹੜੇ ਪੜਾਅ", "ਕਿੰਨਾ ਸਮਾਂ"];
/** A reminder for someone else in the family ("mere bete ko bhi yaad dilao"). */
const FAMILY = [
  "beta", "bete", "beti", "son", "daughter", "family", "parivar", "ghar wale", "gharwale", "papa", "mummy", "father", "mother",
  "बेटा", "बेटे", "बेटी", "परिवार", "घरवाले", "घर वाले", "पापा", "मम्मी", "मुलगा", "मुलाला", "मुलगी", "मुलीला", "कुटुंब",
  "ছেলে", "ছেলেকে", "মেয়ে", "মেয়েকে", "পরিবার", "மகன்", "மகனுக்கு", "மகள்", "மகளுக்கு", "குடும்ப",
  "కొడుకు", "కొడుకుకు", "కూతురు", "కూతురికి", "కుటుంబం", "દીકરો", "દીકરાને", "દીકરી", "દીકરીને", "પરિવાર",
  "ಮಗ", "ಮಗನಿಗೆ", "ಮಗಳು", "ಮಗಳಿಗೆ", "ಕುಟುಂಬ", "മകൻ", "മകന്", "മകൾ", "മകൾക്ക്", "കുടുംബം", "ਪੁੱਤਰ", "ਪੁੱਤ", "ਧੀ", "ਪਰਿਵਾਰ",
];

/** Hearing-day questions: what to bring, which courtroom, what time. */
const HEARING_DAY = [
  "kya le jaana", "kya le jana", "kya lekar", "kya laana", "kya lana", "kaun sa court room", "court room", "courtroom", "kitne baje", "kis samay", "what to bring", "bring", "le jaun", "le jaaun", "le jaaoon",
  "need to bring", "which courtroom", "which court room", "what time", "hearing day", "क्या लेकर", "क्या ले जाना", "क्या लाना", "कोर्ट रूम", "कितने बजे", "कोर्टरूम", "लेकर जाना", "ले जाऊं",
  "काय घेऊन", "किती वाजता", "কী নিয়ে যেতে", "কি নিয়ে যেতে", "কোন এজলাস", "কটার সময়", "என்ன கொண்டு", "எந்த அறை", "எத்தனை மணி",
  "ఏం తీసుకెళ్లాలి", "కోర్టు హాలు", "ఎన్ని గంటలకు", "શું લઈ જવાનું", "કોર્ટ રૂમ", "કેટલા વાગ્યે", "ಏನು ತೆಗೆದುಕೊಂಡು", "ಕೋರ್ಟ್ ಹಾಲ್", "ಎಷ್ಟು ಗಂಟೆಗೆ",
  "എന്ത് കൊണ്ടുപോകണം", "കോടതി മുറി", "എത്ര മണിക്ക്", "ਕੀ ਲੈ ਕੇ", "ਕੋਰਟ ਰੂਮ", "ਕਿੰਨੇ ਵਜੇ",
];

/** Asking what the court's order says. Inflected forms are listed because matching is by whole word. */
/** A word for "case" in each language, so "why" asks about the case and not, say, the date. */
const CASE_WORD = /(\bcase\b|\bkes\b|\bcases\b|mukadma|mukadama|mamla|mamla|केस|मामला|मामले|मुकदमा|मुक़दमा|খটলা|মামলা|মামলাটা|வழக்கு|வழக்கை|కేసు|కేస్|કેસ|ಪ್ರಕರಣ|ಕೇಸ್|ಕೇಸು|കേസ്|ਕੇਸ|ਮੁਕੱਦਮਾ)/i;
/** "What is it about", "what kind of case", "explain my case". */
const CASE_ABOUT = /(\babout\b|kis (baa?re|cheez|chiz|baat)|kis cheez ka|kaisa case|kya case hai|what kind|what type|which kind|explain (my|the|this) case|case (samjhao|samjha do|explain)|किस (बारे|बात|चीज़|चीज)|कैसा केस|क्या केस है|केस समझा|कशाबद्दल|कसली केस|কী নিয়ে|কি নিয়ে|কী ধরনের|কিসের মামলা|எதைப் பற்றி|என்ன வழக்கு|எந்த வகை|దేని గురించి|ఏ రకమైన|ఏమి కేసు|શેના વિશે|કેવો કેસ|શેનો કેસ|ಯಾವುದರ ಬಗ್ಗೆ|ಯಾವ ರೀತಿಯ|ಏನು ಪ್ರಕರಣ|എന്തിനെക്കുറിച്ച്|ഏത് തരം|എന്ത് കേസ്|ਕਿਸ ਬਾਰੇ|ਕਿਹੋ ਜਿਹਾ ਕੇਸ|ਕੀ ਕੇਸ ਹੈ)/i;
/** "Why ...?", in any of the ten languages. */
export const asksWhy = (text: string) => WHY.test(text);
/** "Why": with a word for the case, asks why the case is happening. */
const WHY = /(\bwhy\b|\bkyun\b|\bkyon\b|\bkyu\b|\bkiyon\b|\bkaahe\b|क्यों|क्यूँ|क्यूं|काहे|कशासाठी|कशामुळे|কেন|ஏன்|ఎందుకు|કેમ|શા માટે|ಯಾಕೆ|ಏಕೆ|എന്തിന്|എന്തുകൊണ്ട്|ਕਿਉਂ)/i;

/** "Why was it adjourned / postponed": about the last hearing, answered as such. */
const ADJOURNED = /(adjourn|postpon|\btal (gay|di)|\btaal\b|टल|टाल|स्थगित|पुढे ढकल|মুলতবি|ஒத்திவை|వాయిదా|મુલતવી|ಮುಂದೂಡ|മാറ്റിവ|ਮੁਲਤਵੀ)/i;

const EXPLAIN_ORDER = [
  "order", "orders", "aadesh", "adesh", "hukum", "hukm", "आदेश", "आदेशात", "हुक्म", "हुकुम", "ऑर्डर", "आर्डर", "ऑर्डर्स", "ऑर्डरचा", "আদেশ", "আদেশে", "உத்தரவு", "உத்தரவை",
  "ఉత్తర్వు", "ఉత్తర్వులు", "હુકમ", "ಆದೇಶ", "ಆದೇಶವನ್ನು", "ഉത്തരവ്", "ഉത്തരവിൽ", "ਹੁਕਮ",
];
const ORDINALS: [RegExp, number][] = [
  [/^\s*(1|ek|pehla|pahla|पहला|पहिला|first|one|প্রথম|முதல்|మొదటి|પહેલો|ಮೊದಲ|ഒന്നാമത്തെ|ਪਹਿਲਾ)\s*$/i, 0],
  [/^\s*(2|do|doosra|dusra|दूसरा|दुसरा|second|two|দ্বিতীয়|இரண்டாவது|రెండవ|બીજો|ಎರಡನೇ|രണ്ടാമത്തെ|ਦੂਜਾ)\s*$/i, 1],
];

/** "Haan na", "हो ना": "na" after a yes is a tag ("isn't it"), not a no. */
const YES_TAG = /(haan|han|haa|ha|ho|ji|हाँ|हां|हा|हो|जी)\s+(na|ना|न)(?=\s|$|[,.!?])/giu;
const untagged = (t: string) => t.replace(YES_TAG, "$1");
export const isYes = (t: string) => has(untagged(t), YES) && !has(untagged(t), NO);
export const isNo = (t: string) => has(untagged(t), NO);

/** "Ok", "thank you": nothing to look up. */
const THANKS = ["ok", "okay", "ok ji", "thanks", "thank you", "thank u", "thankyou", "dhanyavad", "dhanyavaad", "dhanyawad", "shukriya", "bahut shukriya", "धन्यवाद", "शुक्रिया", "आभार", "ধন্যবাদ", "நன்றி", "ధన్యవాదాలు", "આભાર", "ಧನ್ಯವಾದ", "നന്ദി", "ਧੰਨਵਾਦ", "ਸ਼ੁਕਰੀਆ"];
const HELP = ["help", "madad", "sahayata", "मदद", "सहायता", "मदत", "সাহায্য", "உதவி", "సహాయం", "મદદ", "ಸಹಾಯ", "സഹായം", "ਮਦਦ"];
/** Only the phrase and a "ji" or "please" around it. */
function onlyOf(text: string, list: string[]): boolean {
  const n = norm(text).trim();
  const rest = list.reduce((acc, p) => acc.replace(new RegExp(`(^|\\s)${norm(p).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)`, "g"), " "), ` ${n} `);
  return n.length > 0 && rest.replace(/\b(ji|please|sir|madam|bahut|very|much)\b|जी/g, " ").trim() === "" && n.split(" ").length <= 4;
}
export const isAdvice = (t: string) => has(t, ADVICE);
/**
 * Wanting a lawyer, or to start a case or a dispute of their own: a
 * volunteer lawyer can take it up. Not "my lawyer did not come".
 */
const NEEDS_LAWYER = [
  "need a lawyer", "need lawyer", "want a lawyer", "find a lawyer", "find me a lawyer", "get a lawyer", "get me a lawyer", "looking for a lawyer", "need an advocate", "find an advocate", "need legal help",
  "file a case", "file case", "file a complaint in court", "start a case", "raise a dispute", "raise dispute", "take legal action", "sue my", "sue the", "go to court against",
  "vakil chahiye", "vakeel chahiye", "vakil chaiye", "vakil dhoond", "vakil dhund", "vakil dila", "lawyer chahiye", "case karna hai", "case karna chahta", "case karna chahti", "case darj karna", "mukadma karna", "mukadma darj karna",
  "वकील चाहिए", "वकील चहिए", "वकील ढूंढ", "वकील ढूँढ", "वकील दिला", "वकील की ज़रूरत", "वकील की जरूरत", "केस करना है", "केस करना चाहता", "केस करना चाहती", "केस दर्ज करना", "केस दर्ज कराना", "मुकदमा करना", "मुक़दमा करना", "मुकदमा दर्ज करना",
  "वकील हवा", "वकील पाहिजे", "केस करायची", "दावा दाखल",
  "উকিল দরকার", "উকিল চাই", "আইনজীবী দরকার", "আইনজীবী চাই", "মামলা করতে চাই", "মামলা করব",
  "வழக்கறிஞர் வேண்டும்", "வக்கீல் வேண்டும்", "வழக்கு தொடர", "வழக்கு போட",
  "లాయర్ కావాలి", "న్యాయవాది కావాలి", "కేసు పెట్టాలి", "కేసు వేయాలి",
  "વકીલ જોઈએ", "વકીલ જોઇએ", "કેસ કરવો છે", "કેસ કરવાનો",
  "ವಕೀಲ ಬೇಕು", "ವಕೀಲರು ಬೇಕು", "ಕೇಸ್ ಹಾಕಬೇಕು", "ದಾವೆ ಹೂಡ",
  "വക്കീൽ വേണം", "അഭിഭാഷകൻ വേണം", "കേസ് കൊടുക്കണം", "കേസ് ഫയൽ",
  "ਵਕੀਲ ਚਾਹੀਦਾ", "ਵਕੀਲ ਚਾਹੀਦੀ", "ਕੇਸ ਕਰਨਾ", "ਮੁਕੱਦਮਾ ਕਰਨਾ",
];
export const isLegalHelp = (t: string) => has(t, LEGAL_HELP) || has(t, NEEDS_LAWYER);

/** A bare greeting with nothing else in it. */
export function isGreeting(text: string): boolean {
  const words = norm(text).trim().split(" ").filter(Boolean);
  return words.length > 0 && words.length <= 3 && words.every((w) => GREET.some((g) => norm(g).trim() === w) || w === "ji" || w === "जी");
}

/** Which stage a "what does X mean" question is about. */
export function termAsked(text: string): StageCode | undefined {
  return TERM_WORDS.find((t) => t.words.test(text))?.stage;
}

function shortAnswer(text: string): boolean {
  return norm(text).trim().split(" ").length <= 4;
}

export function understandByRules(text: string, stage: DialogueStage, lang?: Lang): Understanding {
  const slots: Slots = {};
  const cnr = cnrFromSpeech(text);
  if (cnr.cnr) slots.cnr = cnr.cnr;
  else if (cnr.partial) slots.partialCnr = cnr.partial;
  const phone = phoneFromSpeech(text);
  if (phone) slots.phone = phone;
  // "Family court" names a court, not a relative.
  const withoutCourts = text.replace(/family\s*court|फ़ैमिली कोर्ट|फ़ैमिली कोर्ट|फैमिली कोर्ट|पारिवारिक न्यायालय|कौटुंबिक न्यायालय|পারিবারিক আদালত|குடும்ப நீதிமன்ற\S*|కుటుంబ న్యాయస్థాన\S*|ಕುಟುಂಬ ನ್ಯಾಯಾಲಯ\S*|കുടുംബ കോടതി\S*|ਪਰਿਵਾਰਕ ਅਦਾਲਤ/gi, " ");
  if (has(withoutCourts, FAMILY) || mentionsRelative(withoutCourts)) slots.forFamily = true;

  const pick = (intent: Intent, confidence: number): Understanding => ({ intent, slots, lang, confidence, by: "rules" });

  if ((stage === "await_phone" || stage === "lawyer_phone") && phone) return pick("phone_number", 0.95);
  if (stage === "choose") {
    for (const [re, idx] of ORDINALS) {
      if (re.test(text)) {
        slots.choiceIndex = idx;
        return pick("choose", 0.95);
      }
    }
  }
  if (slots.cnr) return pick("provide_cnr", 0.95);
  if (stopRemindersCommand(text)) return pick("stop_reminders", 0.9);
  if (stage === "idle" && onlyOf(text, THANKS)) return pick("other", 0.85);
  if (stage === "idle" && onlyOf(text, HELP)) return pick("help", 0.85);
  // About Tareekh itself: never a case search.
  if (asksAbout(text)) return pick("about", 0.9);
  if (asksWhatYouCanDo(text)) return pick("help", 0.9);
  if (asksFindByName(text)) return pick("find_by_name", 0.85);
  if (isHistory(text)) return pick("history", 0.9);
  if (isLegalHelp(text)) return pick("legal_help", 0.9);
  // Before advice: "what should I bring?" is a practical question, not legal advice.
  if (has(text, HEARING_DAY)) return pick("hearing_day", 0.85);
  if (isAdvice(text)) return pick("advice", 0.9);
  // The same question in other words. Advice is decided here, before anything
  // else can claim the turn: missing one is the costliest mistake.
  const cue = intentFromCues(text, Boolean(termAsked(text)));
  if (cue === "advice") return pick("advice", 0.9);
  const asked = stage === "confirm" || stage === "advice_offer" || stage === "assist_offer" || stage === "remind_offer" || stage === "stop_offer" || stage === "confirm_phone" || stage === "diary_offer" || stage === "await_phone" || stage === "keep_offer" || stage === "lawyer_offer" || stage === "lawyer_phone";
  if (asked && shortAnswer(text)) {
    if (isYes(text)) return pick("yes", 0.9);
    if (isNo(text)) return pick("no", 0.9);
  }
  // A longer reply that starts with "no" usually carries a correction
  // ("nahi, Purnia wala"); a longer reply with "ji" in it is not a yes.
  // A "nahi" later in a question ("pichhli peshi pe ja nahi paya, kya hua?")
  // is not a reply: only the first two words count.
  if (asked && isNo(norm(text).trim().split(" ").slice(0, 2).join(" "))) return pick("no", 0.75);
  // Telling what happened at their hearing ("aaj gawahi ho gayi, agli
  // tareekh 15 January mili"): an update for their case diary, not a question.
  if (soundsLikeUpdate(text)) return pick("update_case", 0.85);
  // Asking to update, details still to come: the update asks for them.
  if (wantsToUpdate(text)) return pick("update_case", 0.85);
  // A general question about how courts work: a hand-written answer.
  const rule = ruleAsked(text);
  if (rule) {
    slots.rule = rule;
    return pick("ask_rule", 0.85);
  }
  // "What is my case about?", "ye case kyun chal raha hai?" (not about an order or a date).
  if (CASE_WORD.test(text) && (CASE_ABOUT.test(text) || WHY.test(text)) && !has(withoutNames(text), EXPLAIN_ORDER) && !DATE_ASKED.test(text) && !ADJOURNED.test(text)) {
    if (WHY.test(text)) slots.why = true;
    return pick("case_about", 0.85);
  }
  if (has(withoutNames(text), EXPLAIN_ORDER)) return pick("explain_order", 0.85);
  // A fact from the open case's record ("judge kaun hai", "mera vakil kaun
  // hai", "court number kya hai"). Not a reminder with a number in it, and
  // not "which court do I go to, and when" (a date question).
  const fact = asksFindCase(text) ? undefined : factAsked(text);
  if (fact && !slots.phone && !has(text, REMIND_ONLY) && !((fact === "court" || fact === "parties" || fact === "case_number") && DATE_ASKED.test(text))) {
    slots.fact = fact;
    return pick("ask_fact", 0.85);
  }
  if (has(text, REPEAT) && cue !== "ask_next_date") return pick("repeat", 0.8);
  if (has(text, REMIND)) return pick("remind", 0.85);
  if (has(text, MEANING) && termAsked(text)) return pick("ask_meaning", 0.85);
  if (has(text, JOURNEY) || cue === "ask_journey") return pick("ask_journey", 0.8);
  if (has(text, NEXT_STEP)) return pick("ask_next_step", 0.8);
  if (has(text, LAST)) return pick("ask_last", 0.8);
  if (has(text, NEXT_DATE)) return pick("ask_next_date", 0.8);
  // "How do I find my case / my CNR?", "I don't have the case number".
  if (asksFindCase(text)) return pick("find_case_help", 0.85);
  if (stage === "idle" && isGreeting(text)) return pick("greet", 0.9);
  if (slots.partialCnr) return pick("provide_cnr", 0.6);
  if (cue) return pick(cue, 0.7);
  return pick("case_query", 0.4);
}

/**
 * Combine rule and LLM understanding. Rules win for exact things (CNR, phone,
 * yes/no, advice, follow-ups); the LLM wins for names and messy descriptions.
 */
// "My old cases": either a specific question, or a short message that is
// only the phrase ("मेरे केस", not "मेरे केस की अगली तारीख").
const HISTORY_ANY = [/what did you (tell|say to) me (last time|before|earlier)/i, /pichh?li baa?r kya bataya/i, /पिछली बार क्या बताया/, /^\/(history|mycases)\b/i];
const HISTORY_SHORT =
  /(\bmy (old |previous |earlier )cases?\b|\bmy cases\b|\b(old|previous|earlier) cases\b|\b(pichh?l[ae]|puran[ae]|mere) (case|cases|kes)\b|मेरे (केस|मामले)|(पुराने|पिछले|पिछला) (केस|मामले)|(आधीचे|माझे|जुने) केस|(என்|எனது|பழைய) வழக்குகள்|(నా|పాత) కేసులు|(મારા|જૂના) કેસ|(ನನ್ನ|ಹಳೆಯ) (ಪ್ರಕರಣಗಳು|ಕೇಸುಗಳು)|(എന്റെ|പഴയ) കേസുകൾ|(ਮੇਰੇ|ਪੁਰਾਣੇ) ਕੇਸ|(আমার|পুরনো) (মামলা|কেস))/i;

/** Words that only ever mean a reminder (not "batana", which also means "tell me"). */
const REMIND_ONLY = ["yaad", "remind", "reminder", "याद", "रिमाइंडर", "आठवण", "রিমাইন্ডার", "நினைவூட்டு", "గుర్తు చేయండి", "યાદ", "ನೆನಪಿಸಿ", "ഓർമ്മിപ്പിക്ക", "ਯਾਦ"];

const DATE_ASKED = /(tareekh|tarikh|tareek|तारीख़?|date|kab\b|कब|hearing|sunwai|सुनवाई|peshi|पेशी|তারিখ|தேதி|తేదీ|તારીખ|ದಿನಾಂಕ|തീയതി|ਤਾਰੀਖ਼?|तारखे?)/i;

function isHistory(text: string): boolean {
  if (HISTORY_ANY.some((re) => re.test(text))) return true;
  const words = text.replace(/[^\p{L}\p{N}\p{M}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
  // "मेरे केस की तारीख" asks for the date of the case at hand, not the list.
  if (DATE_ASKED.test(text)) return false;
  return words.length <= 4 && HISTORY_SHORT.test(text);
}

/**
 * The model decides what a message means. Rules win only for exact inputs
 * whose digits they read themselves: a full CNR, part of one, a phone number,
 * a numbered choice. Their exact slots always override the model's.
 */
export function mergeModelFirst(rules: Understanding, model: Understanding | null): Understanding {
  if (!model) return rules;
  const exactInput = (rules.intent === "provide_cnr" && Boolean(rules.slots.cnr || rules.slots.partialCnr)) || (rules.intent === "phone_number" && Boolean(rules.slots.phone)) || (rules.intent === "choose" && rules.slots.choiceIndex !== undefined);
  const merged = mergeUnderstanding(rules, model);
  // Questions the model has no intent for (a fact from the record, "who are
  // you", "how do I find my case"): the rules' reading stands.
  const ownIntent = RULES_ONLY.includes(rules.intent) && rules.confidence >= 0.85;
  return { ...merged, intent: exactInput || ownIntent ? rules.intent : model.intent, ...(ownIntent && rules.slots.fact ? { slots: { ...merged.slots, fact: rules.slots.fact } } : {}) };
}

/** Intents only the rules know. */
const RULES_ONLY: Intent[] = ["ask_fact", "about", "find_case_help", "find_by_name"];

export function mergeUnderstanding(rules: Understanding, llm: Understanding | null): Understanding {
  if (!llm) return rules;
  const exact: Intent[] = ["provide_cnr", "phone_number", "choose", "yes", "no", "history", "advice", "legal_help", "ask_meaning", "explain_order", "hearing_day", "repeat", "update_case", "ask_rule", ...RULES_ONLY];
  const intent = exact.includes(rules.intent) && rules.confidence >= 0.75 ? rules.intent : rules.intent === "case_query" ? llm.intent : rules.confidence >= llm.confidence ? rules.intent : llm.intent;
  return {
    intent,
    slots: {
      ...llm.slots,
      // Only part of a CNR was said: the model's full one fills in digits
      // nobody said. Keep the part and ask for the rest.
      ...(rules.slots.partialCnr && !rules.slots.cnr ? { cnr: undefined } : {}),
      ...(rules.slots.rule ? { rule: rules.slots.rule } : {}),
      ...(rules.slots.fact ? { fact: rules.slots.fact } : {}),
      // Exact slots from rules override what the LLM guessed.
      ...(rules.slots.cnr ? { cnr: rules.slots.cnr } : {}),
      ...(rules.slots.partialCnr ? { partialCnr: rules.slots.partialCnr } : {}),
      ...(rules.slots.phone ? { phone: rules.slots.phone } : {}),
      ...(rules.slots.choiceIndex !== undefined ? { choiceIndex: rules.slots.choiceIndex } : {}),
    },
    lang: llm.lang ?? rules.lang,
    confidence: Math.max(rules.confidence, llm.confidence),
    by: "merged",
  };
}
