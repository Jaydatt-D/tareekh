// The laptop ask screens' own words (the Docket's DL01 to DL03), in every
// language: the top bar's pill, the big speak button, the listening lines,
// the empty case file, and the few labels around an answer.

import type { Lang } from "@/core/domain/types";

export type AskWords = {
  /** The pill in the top bar when the court records are read live. */
  live: string;
  /** The same pill when only the sample cases are on. */
  sample: string;
  /** By the hour in India: before noon, before five, after. */
  greet: [string, string, string];
  tapSpeak: string;
  holdSpace: string;
  type: string;
  /** "Listening in Hindi", and whether the language was picked by ear. */
  listeningIn: (name: string, auto: boolean) => string;
  stopHint: string;
  opensHere: string;
  opensHereText: string;
  followUp: string;
  otherCases: string;
  decided: string;
  remindOn: (date: string) => string;
  checked: (time: string) => string;
  /** While an answer about an open case is on its way (phone D04). */
  lookingUp: string;
  steps: [string, string, string];
  /** While any other answer is on its way: said in turn, round and round. */
  working: [string, string, string];
};

export const ASK: Record<Lang, AskWords> = {
  en: {
    live: "eCourts live",
    sample: "Sample cases",
    greet: ["Good morning", "Good afternoon", "Good evening"],
    tapSpeak: "Tap and speak, in your language",
    holdSpace: "or hold Space",
    type: "Type",
    listeningIn: (n, a) => (a ? `Listening in ${n} · auto-detected` : `Listening in ${n}`),
    stopHint: "Tap stop when you finish, or just pause.",
    opensHere: "Your case file opens here",
    opensHereText: "Say your case number, or the names of both sides and the court. The next date, the journey and the papers show here.",
    followUp: "Ask a follow-up",
    otherCases: "Your other cases",
    decided: "Decided",
    remindOn: (d) => `Remind me on ${d}`,
    checked: (t) => `checked ${t}`,
    lookingUp: "Looking it up",
    steps: ["Opening your case file", "Reading the last order", "Writing it in plain words"],
    working: ["Understanding your question", "Checking what I know", "Putting it in simple words"],
  },
  hi: {
    live: "ई-कोर्ट्स लाइव",
    sample: "नमूना केस",
    greet: ["सुप्रभात", "नमस्कार", "शुभ संध्या"],
    tapSpeak: "दबाइए और अपनी भाषा में बोलिए",
    holdSpace: "या Space दबाकर रखिए",
    type: "लिखें",
    listeningIn: (n, a) => (a ? `${n} में सुन रहे हैं · अपने आप पहचानी` : `${n} में सुन रहे हैं`),
    stopHint: "बोल लें तो रोकें दबाइए, या बस रुक जाइए।",
    opensHere: "आपकी केस फ़ाइल यहाँ खुलेगी",
    opensHereText: "अपना केस नंबर बोलिए, या दोनों पक्षों के नाम और अदालत। अगली तारीख़, केस का सफ़र और काग़ज़ यहाँ दिखेंगे।",
    followUp: "आगे पूछिए",
    otherCases: "आपके दूसरे केस",
    decided: "फ़ैसला हो गया",
    remindOn: (d) => `${d} को याद दिलाएँ`,
    checked: (t) => `${t} पर देखा`,
    lookingUp: "देख रहे हैं",
    steps: ["आपकी केस फ़ाइल खोल रहे हैं", "पिछला आदेश पढ़ रहे हैं", "आसान शब्दों में लिख रहे हैं"],
    working: ["आपका सवाल समझ रहे हैं", "जानकारी देख रहे हैं", "आसान शब्दों में लिख रहे हैं"],
  },
  bn: {
    live: "ই-কোর্টস লাইভ",
    sample: "নমুনা মামলা",
    greet: ["সুপ্রভাত", "নমস্কার", "শুভ সন্ধ্যা"],
    tapSpeak: "চাপুন আর নিজের ভাষায় বলুন",
    holdSpace: "বা Space চেপে ধরুন",
    type: "লিখুন",
    listeningIn: (n, a) => (a ? `${n}-য় শুনছি · নিজে থেকে চেনা` : `${n}-য় শুনছি`),
    stopHint: "বলা শেষ হলে থামুন চাপুন, বা শুধু চুপ করুন।",
    opensHere: "আপনার মামলার ফাইল এখানে খুলবে",
    opensHereText: "মামলার নম্বর বলুন, বা দুই পক্ষের নাম আর আদালত। পরের তারিখ, মামলার পথ আর কাগজ এখানে দেখাবে।",
    followUp: "আরও জিজ্ঞাসা করুন",
    otherCases: "আপনার অন্য মামলা",
    decided: "রায় হয়ে গেছে",
    remindOn: (d) => `${d} তারিখে মনে করান`,
    checked: (t) => `${t}-এ দেখা`,
    lookingUp: "দেখছি",
    steps: ["আপনার মামলার ফাইল খুলছি", "শেষ আদেশ পড়ছি", "সহজ কথায় লিখছি"],
    working: ["আপনার প্রশ্ন বুঝছি", "তথ্য দেখছি", "সহজ কথায় লিখছি"],
  },
  ta: {
    live: "இ-கோர்ட்ஸ் நேரலை",
    sample: "மாதிரி வழக்குகள்",
    greet: ["காலை வணக்கம்", "வணக்கம்", "மாலை வணக்கம்"],
    tapSpeak: "தட்டி, உங்கள் மொழியில் பேசுங்கள்",
    holdSpace: "அல்லது Space-ஐ அழுத்திப் பிடியுங்கள்",
    type: "தட்டச்சு",
    listeningIn: (n, a) => (a ? `${n}-இல் கேட்கிறது · தானாகக் கண்டறிந்தது` : `${n}-இல் கேட்கிறது`),
    stopHint: "பேசி முடித்ததும் நிறுத்து தட்டுங்கள், அல்லது சற்று நிறுத்துங்கள்.",
    opensHere: "உங்கள் வழக்குக் கோப்பு இங்கே திறக்கும்",
    opensHereText: "வழக்கு எண்ணைச் சொல்லுங்கள், அல்லது இரு தரப்பின் பெயர்களும் நீதிமன்றமும். அடுத்த தேதி, பயணம், ஆவணங்கள் இங்கே தெரியும்.",
    followUp: "மேலும் கேளுங்கள்",
    otherCases: "உங்கள் மற்ற வழக்குகள்",
    decided: "தீர்ப்பு வந்தது",
    remindOn: (d) => `${d} அன்று நினைவூட்டு`,
    checked: (t) => `${t}-க்குச் சரிபார்த்தது`,
    lookingUp: "பார்க்கிறது",
    steps: ["உங்கள் வழக்குக் கோப்பைத் திறக்கிறது", "கடைசி உத்தரவைப் படிக்கிறது", "எளிய சொற்களில் எழுதுகிறது"],
    working: ["உங்கள் கேள்வியைப் புரிந்துகொள்கிறேன்", "தகவலைப் பார்க்கிறேன்", "எளிய வார்த்தைகளில் எழுதுகிறேன்"],
  },
  mr: {
    live: "ई-कोर्ट्स लाइव्ह",
    sample: "नमुना केस",
    greet: ["सुप्रभात", "नमस्कार", "शुभ संध्याकाळ"],
    tapSpeak: "दाबा आणि तुमच्या भाषेत बोला",
    holdSpace: "किंवा Space दाबून ठेवा",
    type: "लिहा",
    listeningIn: (n, a) => (a ? `${n}मध्ये ऐकत आहे · आपोआप ओळखली` : `${n}मध्ये ऐकत आहे`),
    stopHint: "बोलून झाल्यावर थांबा दाबा, किंवा नुसते थांबा.",
    opensHere: "तुमची केस फाइल इथे उघडेल",
    opensHereText: "केस नंबर सांगा, किंवा दोन्ही पक्षांची नावे आणि न्यायालय. पुढची तारीख, केसचा प्रवास आणि कागद इथे दिसतील.",
    followUp: "पुढे विचारा",
    otherCases: "तुमच्या इतर केस",
    decided: "निकाल लागला",
    remindOn: (d) => `${d} ला आठवण द्या`,
    checked: (t) => `${t} ला पाहिले`,
    lookingUp: "पाहत आहे",
    steps: ["तुमची केस फाइल उघडत आहे", "शेवटचा आदेश वाचत आहे", "सोप्या शब्दांत लिहित आहे"],
    working: ["तुमचा प्रश्न समजून घेत आहे", "माहिती पाहत आहे", "सोप्या शब्दांत लिहित आहे"],
  },
  te: {
    live: "ఇ-కోర్ట్స్ లైవ్",
    sample: "నమూనా కేసులు",
    greet: ["శుభోదయం", "నమస్కారం", "శుభ సాయంత్రం"],
    tapSpeak: "నొక్కి, మీ భాషలో మాట్లాడండి",
    holdSpace: "లేదా Space నొక్కి పట్టుకోండి",
    type: "టైప్ చేయండి",
    listeningIn: (n, a) => (a ? `${n}లో వింటోంది · దానంతట అదే గుర్తించింది` : `${n}లో వింటోంది`),
    stopHint: "మాట్లాడటం అయ్యాక ఆపు నొక్కండి, లేదా కాసేపు ఆగండి.",
    opensHere: "మీ కేసు ఫైల్ ఇక్కడ తెరుచుకుంటుంది",
    opensHereText: "కేసు నంబర్ చెప్పండి, లేదా ఇరుపక్షాల పేర్లు, కోర్టు. తదుపరి తేదీ, ప్రయాణం, పత్రాలు ఇక్కడ కనిపిస్తాయి.",
    followUp: "ఇంకా అడగండి",
    otherCases: "మీ ఇతర కేసులు",
    decided: "తీర్పు వచ్చింది",
    remindOn: (d) => `${d}న గుర్తు చేయండి`,
    checked: (t) => `${t}కి చూసింది`,
    lookingUp: "చూస్తోంది",
    steps: ["మీ కేసు ఫైల్ తెరుస్తోంది", "చివరి ఆదేశం చదువుతోంది", "సులభమైన మాటల్లో రాస్తోంది"],
    working: ["మీ ప్రశ్నను అర్థం చేసుకుంటున్నాను", "సమాచారం చూస్తున్నాను", "సులభమైన మాటల్లో రాస్తున్నాను"],
  },
  gu: {
    live: "ઈ-કોર્ટ્સ લાઈવ",
    sample: "નમૂનાના કેસ",
    greet: ["સુપ્રભાત", "નમસ્તે", "શુભ સાંજ"],
    tapSpeak: "દબાવો અને તમારી ભાષામાં બોલો",
    holdSpace: "અથવા Space દબાવી રાખો",
    type: "લખો",
    listeningIn: (n, a) => (a ? `${n}માં સાંભળે છે · જાતે ઓળખી` : `${n}માં સાંભળે છે`),
    stopHint: "બોલી લો પછી રોકો દબાવો, અથવા ફક્ત અટકો.",
    opensHere: "તમારી કેસ ફાઈલ અહીં ખૂલશે",
    opensHereText: "કેસ નંબર બોલો, અથવા બંને પક્ષનાં નામ અને કોર્ટ. આગલી તારીખ, કેસની સફર અને કાગળો અહીં દેખાશે.",
    followUp: "આગળ પૂછો",
    otherCases: "તમારા બીજા કેસ",
    decided: "ચુકાદો આવી ગયો",
    remindOn: (d) => `${d}એ યાદ અપાવો`,
    checked: (t) => `${t}એ જોયું`,
    lookingUp: "જોઈ રહ્યા છીએ",
    steps: ["તમારી કેસ ફાઈલ ખોલી રહ્યા છીએ", "છેલ્લો હુકમ વાંચી રહ્યા છીએ", "સરળ શબ્દોમાં લખી રહ્યા છીએ"],
    working: ["તમારો પ્રશ્ન સમજી રહ્યો છું", "માહિતી જોઈ રહ્યો છું", "સરળ શબ્દોમાં લખી રહ્યો છું"],
  },
  kn: {
    live: "ಇ-ಕೋರ್ಟ್ಸ್ ಲೈವ್",
    sample: "ಮಾದರಿ ಪ್ರಕರಣಗಳು",
    greet: ["ಶುಭೋದಯ", "ನಮಸ್ಕಾರ", "ಶುಭ ಸಂಜೆ"],
    tapSpeak: "ಒತ್ತಿ, ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ಮಾತನಾಡಿ",
    holdSpace: "ಅಥವಾ Space ಒತ್ತಿ ಹಿಡಿಯಿರಿ",
    type: "ಟೈಪ್ ಮಾಡಿ",
    listeningIn: (n, a) => (a ? `${n}ದಲ್ಲಿ ಕೇಳುತ್ತಿದೆ · ತಾನಾಗಿ ಗುರುತಿಸಿದೆ` : `${n}ದಲ್ಲಿ ಕೇಳುತ್ತಿದೆ`),
    stopHint: "ಮಾತು ಮುಗಿದಾಗ ನಿಲ್ಲಿಸಿ ಒತ್ತಿ, ಅಥವಾ ಸುಮ್ಮನೆ ನಿಲ್ಲಿಸಿ.",
    opensHere: "ನಿಮ್ಮ ಪ್ರಕರಣದ ಫೈಲ್ ಇಲ್ಲಿ ತೆರೆಯುತ್ತದೆ",
    opensHereText: "ಪ್ರಕರಣ ಸಂಖ್ಯೆ ಹೇಳಿ, ಅಥವಾ ಎರಡೂ ಕಡೆಯವರ ಹೆಸರು ಮತ್ತು ನ್ಯಾಯಾಲಯ. ಮುಂದಿನ ದಿನಾಂಕ, ಪ್ರಯಾಣ ಮತ್ತು ದಾಖಲೆಗಳು ಇಲ್ಲಿ ಕಾಣುತ್ತವೆ.",
    followUp: "ಮುಂದೆ ಕೇಳಿ",
    otherCases: "ನಿಮ್ಮ ಇತರ ಪ್ರಕರಣಗಳು",
    decided: "ತೀರ್ಪು ಬಂದಿದೆ",
    remindOn: (d) => `${d}ರಂದು ನೆನಪಿಸಿ`,
    checked: (t) => `${t}ಕ್ಕೆ ನೋಡಿದೆ`,
    lookingUp: "ನೋಡುತ್ತಿದೆ",
    steps: ["ನಿಮ್ಮ ಪ್ರಕರಣದ ಫೈಲ್ ತೆರೆಯುತ್ತಿದೆ", "ಕೊನೆಯ ಆದೇಶ ಓದುತ್ತಿದೆ", "ಸರಳ ಪದಗಳಲ್ಲಿ ಬರೆಯುತ್ತಿದೆ"],
    working: ["ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಅರ್ಥ ಮಾಡಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ", "ಮಾಹಿತಿ ನೋಡುತ್ತಿದ್ದೇನೆ", "ಸರಳ ಪದಗಳಲ್ಲಿ ಬರೆಯುತ್ತಿದ್ದೇನೆ"],
  },
  ml: {
    live: "ഇ-കോർട്ട്സ് ലൈവ്",
    sample: "മാതൃകാ കേസുകൾ",
    greet: ["സുപ്രഭാതം", "നമസ്കാരം", "ശുഭസന്ധ്യ"],
    tapSpeak: "അമർത്തി, നിങ്ങളുടെ ഭാഷയിൽ സംസാരിക്കൂ",
    holdSpace: "അല്ലെങ്കിൽ Space അമർത്തിപ്പിടിക്കൂ",
    type: "ടൈപ്പ് ചെയ്യൂ",
    listeningIn: (n, a) => (a ? `${n}യിൽ കേൾക്കുന്നു · സ്വയം തിരിച്ചറിഞ്ഞു` : `${n}യിൽ കേൾക്കുന്നു`),
    stopHint: "പറഞ്ഞു കഴിഞ്ഞാൽ നിർത്തുക അമർത്തൂ, അല്ലെങ്കിൽ ഒന്നു നിർത്തൂ.",
    opensHere: "നിങ്ങളുടെ കേസ് ഫയൽ ഇവിടെ തുറക്കും",
    opensHereText: "കേസ് നമ്പർ പറയൂ, അല്ലെങ്കിൽ ഇരുകക്ഷികളുടെയും പേരും കോടതിയും. അടുത്ത തീയതി, യാത്ര, രേഖകൾ ഇവിടെ കാണാം.",
    followUp: "കൂടുതൽ ചോദിക്കൂ",
    otherCases: "നിങ്ങളുടെ മറ്റ് കേസുകൾ",
    decided: "വിധി വന്നു",
    remindOn: (d) => `${d}ന് ഓർമിപ്പിക്കുക`,
    checked: (t) => `${t}ന് നോക്കി`,
    lookingUp: "നോക്കുന്നു",
    steps: ["നിങ്ങളുടെ കേസ് ഫയൽ തുറക്കുന്നു", "അവസാന ഉത്തരവ് വായിക്കുന്നു", "ലളിതമായ വാക്കുകളിൽ എഴുതുന്നു"],
    working: ["നിങ്ങളുടെ ചോദ്യം മനസ്സിലാക്കുന്നു", "വിവരങ്ങൾ നോക്കുന്നു", "ലളിതമായ വാക്കുകളിൽ എഴുതുന്നു"],
  },
  pa: {
    live: "ਈ-ਕੋਰਟਸ ਲਾਈਵ",
    sample: "ਨਮੂਨਾ ਕੇਸ",
    greet: ["ਸ਼ੁਭ ਸਵੇਰ", "ਸਤ ਸ੍ਰੀ ਅਕਾਲ", "ਸ਼ੁਭ ਸ਼ਾਮ"],
    tapSpeak: "ਦਬਾਓ ਅਤੇ ਆਪਣੀ ਭਾਸ਼ਾ ਵਿੱਚ ਬੋਲੋ",
    holdSpace: "ਜਾਂ Space ਦਬਾ ਕੇ ਰੱਖੋ",
    type: "ਲਿਖੋ",
    listeningIn: (n, a) => (a ? `${n} ਵਿੱਚ ਸੁਣ ਰਿਹਾ ਹੈ · ਆਪਣੇ ਆਪ ਪਛਾਣੀ` : `${n} ਵਿੱਚ ਸੁਣ ਰਿਹਾ ਹੈ`),
    stopHint: "ਬੋਲ ਲਓ ਤਾਂ ਰੋਕੋ ਦਬਾਓ, ਜਾਂ ਬੱਸ ਰੁਕ ਜਾਓ।",
    opensHere: "ਤੁਹਾਡੀ ਕੇਸ ਫ਼ਾਈਲ ਇੱਥੇ ਖੁੱਲ੍ਹੇਗੀ",
    opensHereText: "ਕੇਸ ਨੰਬਰ ਬੋਲੋ, ਜਾਂ ਦੋਵਾਂ ਧਿਰਾਂ ਦੇ ਨਾਂ ਅਤੇ ਅਦਾਲਤ। ਅਗਲੀ ਤਾਰੀਖ਼, ਕੇਸ ਦਾ ਸਫ਼ਰ ਅਤੇ ਕਾਗ਼ਜ਼ ਇੱਥੇ ਦਿਸਣਗੇ।",
    followUp: "ਹੋਰ ਪੁੱਛੋ",
    otherCases: "ਤੁਹਾਡੇ ਹੋਰ ਕੇਸ",
    decided: "ਫ਼ੈਸਲਾ ਹੋ ਗਿਆ",
    remindOn: (d) => `${d} ਨੂੰ ਯਾਦ ਕਰਾਓ`,
    checked: (t) => `${t} ਵਜੇ ਵੇਖਿਆ`,
    lookingUp: "ਵੇਖ ਰਹੇ ਹਾਂ",
    steps: ["ਤੁਹਾਡੀ ਕੇਸ ਫ਼ਾਈਲ ਖੋਲ੍ਹ ਰਹੇ ਹਾਂ", "ਪਿਛਲਾ ਹੁਕਮ ਪੜ੍ਹ ਰਹੇ ਹਾਂ", "ਸੌਖੇ ਸ਼ਬਦਾਂ ਵਿੱਚ ਲਿਖ ਰਹੇ ਹਾਂ"],
    working: ["ਤੁਹਾਡਾ ਸਵਾਲ ਸਮਝ ਰਿਹਾ ਹਾਂ", "ਜਾਣਕਾਰੀ ਦੇਖ ਰਿਹਾ ਹਾਂ", "ਸੌਖੇ ਸ਼ਬਦਾਂ ਵਿੱਚ ਲਿਖ ਰਿਹਾ ਹਾਂ"],
  },
};

/** Which of the three greetings fits now, by the clock in India. */
export function partOfDay(now: Date): 0 | 1 | 2 {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(now));
  return h < 12 ? 0 : h < 17 ? 1 : 2;
}
