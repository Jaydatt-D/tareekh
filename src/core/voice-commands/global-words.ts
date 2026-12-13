// What the page mic says for requests that are not about one page: what a
// lawyer has sent, and handing a request over to the chat.

import type { Lang } from "@/core/domain/types";

export type GlobalWords = {
  signIn: string;
  noLawyer: string;
  nothingNew: string;
  /** An update from a lawyer, waiting for the person's yes or no. */
  pending: (lawyer: string, title: string) => string;
  /** A reminder or note from a lawyer. */
  message: (lawyer: string, kind: "reminder" | "note", date: string, title: string, text: string) => string;
  /** Before the chat takes over the request. */
  toChat: string;
};

export const GLOBAL_WORDS: Record<Lang, GlobalWords> = {
  en: {
    signIn: "Please sign in first.",
    noLawyer: "None of your cases has a lawyer yet. On a case page, open Your lawyer to add one.",
    nothingNew: "Your lawyer hasn't sent anything in the last two weeks.",
    pending: (l, t) => `${l} sent an update about ${t}. It is waiting for your yes or no on the case page.`,
    message: (l, k, d, t, x) => `On ${d}, ${l} sent a ${k === "note" ? "note" : "reminder"} about ${t}: ${x}`,
    toChat: "I'll do that in the chat.",
  },
  hi: {
    signIn: "पहले साइन इन कीजिए।",
    noLawyer: "आपके किसी केस में अभी वकील नहीं जुड़ा है। केस के पेज पर 'आपका वकील' खोलकर जोड़िए।",
    nothingNew: "पिछले दो हफ़्तों में आपके वकील ने कुछ नहीं भेजा।",
    pending: (l, t) => `${l} ने ${t} के बारे में एक अपडेट भेजा है। केस के पेज पर वह आपकी हाँ या ना का इंतज़ार कर रहा है।`,
    message: (l, k, d, t, x) => `${d} को ${l} ने ${t} के बारे में ${k === "note" ? "एक नोट" : "एक रिमाइंडर"} भेजा: ${x}`,
    toChat: "यह मैं चैट में करता हूँ।",
  },
  bn: {
    signIn: "আগে সাইন ইন করুন।",
    noLawyer: "আপনার কোনো মামলায় এখনও উকিল যুক্ত নেই। মামলার পাতায় 'আপনার উকিল' খুলে যোগ করুন।",
    nothingNew: "গত দুই সপ্তাহে আপনার উকিল কিছু পাঠাননি।",
    pending: (l, t) => `${l} ${t} নিয়ে একটি আপডেট পাঠিয়েছেন। মামলার পাতায় সেটি আপনার হ্যাঁ বা না-র অপেক্ষায় আছে।`,
    message: (l, k, d, t, x) => `${d} তারিখে ${l} ${t} নিয়ে ${k === "note" ? "একটি নোট" : "একটি রিমাইন্ডার"} পাঠিয়েছেন: ${x}`,
    toChat: "এটা আমি চ্যাটে করছি।",
  },
  ta: {
    signIn: "முதலில் உள்நுழையுங்கள்.",
    noLawyer: "உங்கள் எந்த வழக்கிலும் இன்னும் வழக்கறிஞர் சேர்க்கப்படவில்லை. வழக்குப் பக்கத்தில் 'உங்கள் வழக்கறிஞர்' திறந்து சேர்க்கவும்.",
    nothingNew: "கடந்த இரண்டு வாரங்களில் உங்கள் வழக்கறிஞர் எதுவும் அனுப்பவில்லை.",
    pending: (l, t) => `${l} ${t} பற்றி ஒரு புதுப்பிப்பு அனுப்பியுள்ளார். வழக்குப் பக்கத்தில் அது உங்கள் ஆம் அல்லது இல்லை பதிலுக்காகக் காத்திருக்கிறது.`,
    message: (l, k, d, t, x) => `${d} அன்று ${l} ${t} பற்றி ${k === "note" ? "ஒரு குறிப்பு" : "ஒரு நினைவூட்டல்"} அனுப்பினார்: ${x}`,
    toChat: "இதை அரட்டையில் செய்கிறேன்.",
  },
  mr: {
    signIn: "आधी साइन इन करा.",
    noLawyer: "तुमच्या कोणत्याही केसमध्ये अजून वकील जोडलेला नाही. केसच्या पानावर 'तुमचा वकील' उघडून जोडा.",
    nothingNew: "गेल्या दोन आठवड्यांत तुमच्या वकिलांनी काहीही पाठवलेले नाही.",
    pending: (l, t) => `${l} यांनी ${t} बद्दल एक अपडेट पाठवला आहे. केसच्या पानावर तो तुमच्या हो किंवा नाहीची वाट पाहत आहे.`,
    message: (l, k, d, t, x) => `${d} रोजी ${l} यांनी ${t} बद्दल ${k === "note" ? "एक नोट" : "एक रिमाइंडर"} पाठवला: ${x}`,
    toChat: "हे मी चॅटमध्ये करतो.",
  },
  te: {
    signIn: "ముందుగా సైన్ ఇన్ చేయండి.",
    noLawyer: "మీ ఏ కేసులోనూ ఇంకా లాయర్ చేరలేదు. కేసు పేజీలో 'మీ లాయర్' తెరిచి చేర్చండి.",
    nothingNew: "గత రెండు వారాల్లో మీ లాయర్ ఏమీ పంపలేదు.",
    pending: (l, t) => `${l} ${t} గురించి ఒక అప్‌డేట్ పంపారు. కేసు పేజీలో అది మీ అవును లేదా కాదు కోసం వేచి ఉంది.`,
    message: (l, k, d, t, x) => `${d}న ${l} ${t} గురించి ${k === "note" ? "ఒక నోట్" : "ఒక రిమైండర్"} పంపారు: ${x}`,
    toChat: "దీన్ని చాట్‌లో చేస్తాను.",
  },
  gu: {
    signIn: "પહેલાં સાઇન ઇન કરો.",
    noLawyer: "તમારા કોઈ કેસમાં હજી વકીલ ઉમેરાયા નથી. કેસના પાના પર 'તમારા વકીલ' ખોલીને ઉમેરો.",
    nothingNew: "છેલ્લા બે અઠવાડિયામાં તમારા વકીલે કંઈ મોકલ્યું નથી.",
    pending: (l, t) => `${l}એ ${t} વિશે એક અપડેટ મોકલ્યું છે. કેસના પાના પર તે તમારા હા કે નાની રાહ જુએ છે.`,
    message: (l, k, d, t, x) => `${d}એ ${l}એ ${t} વિશે ${k === "note" ? "એક નોંધ" : "એક રિમાઇન્ડર"} મોકલ્યું: ${x}`,
    toChat: "આ હું ચેટમાં કરું છું.",
  },
  kn: {
    signIn: "ಮೊದಲು ಸೈನ್ ಇನ್ ಮಾಡಿ.",
    noLawyer: "ನಿಮ್ಮ ಯಾವ ಕೇಸ್‌ಗೂ ಇನ್ನೂ ವಕೀಲರನ್ನು ಸೇರಿಸಿಲ್ಲ. ಕೇಸ್ ಪುಟದಲ್ಲಿ 'ನಿಮ್ಮ ವಕೀಲರು' ತೆರೆದು ಸೇರಿಸಿ.",
    nothingNew: "ಕಳೆದ ಎರಡು ವಾರಗಳಲ್ಲಿ ನಿಮ್ಮ ವಕೀಲರು ಏನನ್ನೂ ಕಳುಹಿಸಿಲ್ಲ.",
    pending: (l, t) => `${l} ಅವರು ${t} ಬಗ್ಗೆ ಒಂದು ಅಪ್‌ಡೇಟ್ ಕಳುಹಿಸಿದ್ದಾರೆ. ಕೇಸ್ ಪುಟದಲ್ಲಿ ಅದು ನಿಮ್ಮ ಹೌದು ಅಥವಾ ಇಲ್ಲಕ್ಕಾಗಿ ಕಾಯುತ್ತಿದೆ.`,
    message: (l, k, d, t, x) => `${d}ರಂದು ${l} ಅವರು ${t} ಬಗ್ಗೆ ${k === "note" ? "ಒಂದು ಟಿಪ್ಪಣಿ" : "ಒಂದು ಜ್ಞಾಪನೆ"} ಕಳುಹಿಸಿದರು: ${x}`,
    toChat: "ಇದನ್ನು ಚಾಟ್‌ನಲ್ಲಿ ಮಾಡುತ್ತೇನೆ.",
  },
  ml: {
    signIn: "ആദ്യം സൈൻ ഇൻ ചെയ്യൂ.",
    noLawyer: "നിങ്ങളുടെ ഒരു കേസിലും ഇതുവരെ വക്കീലിനെ ചേർത്തിട്ടില്ല. കേസ് പേജിൽ 'നിങ്ങളുടെ വക്കീൽ' തുറന്ന് ചേർക്കൂ.",
    nothingNew: "കഴിഞ്ഞ രണ്ടാഴ്ചയിൽ നിങ്ങളുടെ വക്കീൽ ഒന്നും അയച്ചിട്ടില്ല.",
    pending: (l, t) => `${l} ${t} സംബന്ധിച്ച് ഒരു അപ്‌ഡേറ്റ് അയച്ചിട്ടുണ്ട്. കേസ് പേജിൽ അത് നിങ്ങളുടെ അതെ അല്ലെങ്കിൽ ഇല്ല എന്ന മറുപടിക്കായി കാത്തിരിക്കുന്നു.`,
    message: (l, k, d, t, x) => `${d}ന് ${l} ${t} സംബന്ധിച്ച് ${k === "note" ? "ഒരു കുറിപ്പ്" : "ഒരു ഓർമ്മപ്പെടുത്തൽ"} അയച്ചു: ${x}`,
    toChat: "ഇത് ചാറ്റിൽ ചെയ്യാം.",
  },
  pa: {
    signIn: "ਪਹਿਲਾਂ ਸਾਈਨ ਇਨ ਕਰੋ।",
    noLawyer: "ਤੁਹਾਡੇ ਕਿਸੇ ਕੇਸ ਵਿੱਚ ਅਜੇ ਵਕੀਲ ਨਹੀਂ ਜੁੜਿਆ। ਕੇਸ ਦੇ ਪੰਨੇ 'ਤੇ 'ਤੁਹਾਡਾ ਵਕੀਲ' ਖੋਲ੍ਹ ਕੇ ਜੋੜੋ।",
    nothingNew: "ਪਿਛਲੇ ਦੋ ਹਫ਼ਤਿਆਂ ਵਿੱਚ ਤੁਹਾਡੇ ਵਕੀਲ ਨੇ ਕੁਝ ਨਹੀਂ ਭੇਜਿਆ।",
    pending: (l, t) => `${l} ਨੇ ${t} ਬਾਰੇ ਇੱਕ ਅੱਪਡੇਟ ਭੇਜੀ ਹੈ। ਕੇਸ ਦੇ ਪੰਨੇ 'ਤੇ ਉਹ ਤੁਹਾਡੀ ਹਾਂ ਜਾਂ ਨਾਂਹ ਦੀ ਉਡੀਕ ਕਰ ਰਹੀ ਹੈ।`,
    message: (l, k, d, t, x) => `${d} ਨੂੰ ${l} ਨੇ ${t} ਬਾਰੇ ${k === "note" ? "ਇੱਕ ਨੋਟ" : "ਇੱਕ ਰਿਮਾਈਂਡਰ"} ਭੇਜਿਆ: ${x}`,
    toChat: "ਇਹ ਮੈਂ ਚੈਟ ਵਿੱਚ ਕਰਦਾ ਹਾਂ।",
  },
};

// "Has my lawyer sent anything?", "vakil ne kuch bheja?", "वकील का कोई मैसेज?"
const LAWYER = /\b(lawyer|lawyers|advocate|vakil|wakil|vakeel|wakeel)\b|वकील|উকিল|வழக்கறிஞர்|వకీలు|లాయర్|વકીલ|ವಕೀಲ|വക്കീൽ|ਵਕੀਲ/iu;
const NEWS =
  /\b(sent|send|message|messages|msg|note|notes|update|updates|reminder|reminders|bheja|bheji|bheje|bhejaa|khabar)\b|भेजा|भेजी|भेजे|मैसेज|संदेश|अपडेट|नोट|रिमाइंडर|খবর|পাঠিয়েছ|அனுப்ப|పంప|મોકલ|ಕಳುಹಿಸ|അയച്ച|ਭੇਜ/iu;
// Advice about the lawyer, not news from them: "should I send my lawyer a note?"
const ADVICE = /\b(should|shall|must|hire|change|replace|fees?|chahiye|badal)\b|चाहिए|बदल/iu;

/** Asks whether their lawyer has sent anything. */
export function asksLawyerNews(text: string): boolean {
  return LAWYER.test(text) && NEWS.test(text) && !ADVICE.test(text);
}

/** "…and…" said in one go: the requests in it, in order. Names joined by "and" stay together. */
export function splitRequests(text: string): string[] {
  const parts = text
    .split(/\s*,?\s+(?:and\s+then|and\s+also|and|then|also|aur|phir|fir)\s+(?=(?:can|could|please|pls|also|tell|show|open|see|check|read|go|add|find|did|has|have|is|are|what|when|who|how|my|let|remind|look|kya|mera|meri|mere|batao|dekho|bata|khol|jodo)\b)|\s+(?:और|फिर|तथा)\s+(?=(?:क्या|मेरा|मेरी|मेरे|बताओ|देखो|बताइए|देखिए|खोलो|जोड़ो|वकील)\b)/iu)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 1 ? parts.slice(0, 3) : [text];
}
