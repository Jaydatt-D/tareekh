// Languages, spoken phrases and on-screen labels.
//
// Five languages have hand-written phrases, so the full flow works in them
// even without an LLM key: Hindi, English, Bengali, Tamil and Marathi. Other
// Indian languages are detected and explained by the LLM when its key is set;
// fixed prompts in those languages fall back to Hindi.

export type Lang = "hi" | "en" | "bn" | "ta" | "mr" | "te" | "gu" | "kn" | "ml" | "pa";
export type PhraseLang = "hi" | "en" | "bn" | "ta" | "mr";

export const LANGS: Record<Lang, { native: string; english: string; bcp47: string }> = {
  hi: { native: "हिन्दी", english: "Hindi", bcp47: "hi-IN" },
  en: { native: "English", english: "English", bcp47: "en-IN" },
  bn: { native: "বাংলা", english: "Bengali", bcp47: "bn-IN" },
  ta: { native: "தமிழ்", english: "Tamil", bcp47: "ta-IN" },
  mr: { native: "मराठी", english: "Marathi", bcp47: "mr-IN" },
  te: { native: "తెలుగు", english: "Telugu", bcp47: "te-IN" },
  gu: { native: "ગુજરાતી", english: "Gujarati", bcp47: "gu-IN" },
  kn: { native: "ಕನ್ನಡ", english: "Kannada", bcp47: "kn-IN" },
  ml: { native: "മലയാളം", english: "Malayalam", bcp47: "ml-IN" },
  pa: { native: "ਪੰਜਾਬੀ", english: "Punjabi", bcp47: "pa-IN" },
};

/** Languages offered as chips on the home screen. */
export const CHIP_LANGS: PhraseLang[] = ["hi", "en", "bn", "ta", "mr"];

export function isLang(value: unknown): value is Lang {
  return typeof value === "string" && value in LANGS;
}

export function phraseLang(lang: Lang): PhraseLang {
  return (["hi", "en", "bn", "ta", "mr"] as const).includes(lang as PhraseLang)
    ? (lang as PhraseLang)
    : "hi";
}

/**
 * Guess the language from the script of a transcript. Latin-script text is
 * treated as Hinglish (Hindi) when it contains common Hindi words, otherwise
 * English. Devanagari is ambiguous between Hindi and Marathi, so the caller's
 * current language wins when it is Marathi.
 */
export function detectLangFromText(text: string, current?: Lang): Lang | undefined {
  const t = text.trim();
  if (!t) return undefined;
  const count = (re: RegExp) => (t.match(re) || []).length;
  const scripts: [Lang, number][] = [
    ["hi", count(/[ऀ-ॿ]/g)],
    ["bn", count(/[ঀ-৿]/g)],
    ["pa", count(/[਀-੿]/g)],
    ["gu", count(/[઀-૿]/g)],
    ["ta", count(/[஀-௿]/g)],
    ["te", count(/[ఀ-౿]/g)],
    ["kn", count(/[ಀ-೿]/g)],
    ["ml", count(/[ഀ-ൿ]/g)],
  ];
  scripts.sort((a, b) => b[1] - a[1]);
  if (scripts[0][1] > 0) {
    const top = scripts[0][0];
    if (top === "hi") {
      if (current === "mr" || /(आहे|माझी|माझा|नाही|मला|तुमच|कोर्टात)/.test(t)) return "mr";
      return "hi";
    }
    return top;
  }
  if (/\b(mera|meri|hai|hain|ka|ki|ke|mein|nahi|nahin|kya|haan|kab|tareekh|tarikh|batao|bataiye|aur|ko|namaste|namaskar|haan|ji)\b/i.test(t)) {
    return "hi";
  }
  return /[a-z]/i.test(t) ? "en" : undefined;
}

export function formatDate(iso: string, lang: Lang): string {
  const d = new Date(`${iso}T00:00:00+05:30`);
  try {
    return new Intl.DateTimeFormat(LANGS[lang].bcp47, {
      day: "numeric",
      month: "long",
      timeZone: "Asia/Kolkata",
    }).format(d);
  } catch {
    return iso;
  }
}

export type Purpose =
  | "appearance"
  | "reply"
  | "evidence"
  | "arguments"
  | "judgment"
  | "mediation"
  | "adjourned"
  | "charge";

type PurposeText = Record<Purpose, { last: string; next: string }>;

export type Phrases = {
  greet: string;
  confirm: (petitioner: string, respondent: string, court: string) => string;
  choice: (options: string[]) => string;
  retry: string;
  retryPhoto: string;
  notFound: string;
  partialCnr: string;
  blurry: string;
  no: string;
  advice: string;
  legalHelp: string;
  askPhone: string;
  badPhone: string;
  remindSet: (date: string) => string;
  reminderMsg: (court: string, date: string) => string;
  outdated: string;
  photoKeyNotSet: string;
  needsCheck: string;
  next: (date: string, court: string) => string;
  last: (date: string, what: string) => string;
  nextWhat: (what: string) => string;
  disposed: (date: string) => string;
  noNextDate: string;
  purposes: PurposeText;
};

export const PHRASES: Record<PhraseLang, Phrases> = {
  hi: {
    greet: "नमस्ते, मैं तारीख़ हूँ। अपने केस के बारे में बोलिए, या कोर्ट के काग़ज़ की फ़ोटो भेजिए।",
    confirm: (p, r, c) => `आपने कहा: ${p} बनाम ${r}, ${c}। सही है?`,
    choice: (o) => `${o.join(" या ")}?`,
    retry: "आवाज़ साफ़ नहीं आई, थोड़ा पास आकर दोबारा बोलिए।",
    retryPhoto: "आवाज़ अब भी साफ़ नहीं है। आप कोर्ट के काग़ज़ की फ़ोटो भी भेज सकते हैं।",
    notFound: "यह केस नहीं मिला। कोर्ट के काग़ज़ की फ़ोटो भेज दीजिए, या CNR नंबर बोलिए।",
    partialCnr: "CNR नंबर पूरा नहीं आया। बाक़ी हिस्सा धीरे-धीरे दोबारा बोलिए।",
    blurry: "फ़ोटो साफ़ नहीं है, रोशनी में दोबारा खींचिए।",
    no: "ठीक है, केस के बारे में दोबारा बोलिए।",
    advice: "मैं क़ानूनी सलाह नहीं दे सकता, लेकिन मुफ़्त सरकारी क़ानूनी मदद दिला सकता हूँ। जोड़ूँ?",
    legalHelp:
      "मुफ़्त क़ानूनी मदद के लिए 15100 पर कॉल कीजिए। यह विधिक सेवा प्राधिकरण की हेल्पलाइन है। आप टेली-लॉ से भी बात कर सकते हैं।",
    askPhone: "रिमाइंडर के लिए अपना दस अंक का मोबाइल नंबर बोलिए।",
    badPhone: "नंबर पूरा नहीं आया। दस अंक का मोबाइल नंबर दोबारा बोलिए।",
    remindSet: (d) => `ठीक है। ${d} की तारीख़ से दो दिन पहले सुबह आपको याद दिलाएँगे।`,
    reminderMsg: (c, d) => `याद दिला रहे हैं: ${d} को ${c} में आपके केस की तारीख़ है।`,
    outdated: "eCourts अभी नहीं खुल रहा, यह जानकारी पुरानी हो सकती है।",
    photoKeyNotSet: "फ़ोटो पढ़ने की सुविधा अभी चालू नहीं है (key not set)। कृपया केस के बारे में बोलिए।",
    needsCheck: "कोई बात अलग लगे तो अपने कोर्ट नोटिस या कोर्ट ऑफ़िस से मिला लें।",
    next: (d, c) => `आपकी अगली तारीख़ ${d} है, ${c} में।`,
    last: (d, w) => `पिछली बार ${d} को ${w}।`,
    nextWhat: (w) => `अगली बार ${w}।`,
    disposed: (d) => `आपका केस ${d} को निपट गया है।`,
    noNextDate: "अभी अगली तारीख़ तय नहीं हुई है।",
    purposes: {
      appearance: { last: "दोनों पक्षों को हाज़िर होना था", next: "दोनों पक्षों को कोर्ट में हाज़िर होना है" },
      reply: { last: "जज ने दूसरी पार्टी को जवाब देने का समय दिया", next: "दूसरी पार्टी को अपना जवाब देना है" },
      evidence: { last: "गवाही और सबूत की सुनवाई हुई", next: "गवाही और सबूत पेश होंगे" },
      arguments: { last: "दोनों वकीलों ने बहस की", next: "दोनों तरफ़ से बहस होगी" },
      judgment: { last: "फ़ैसला सुरक्षित रखा गया", next: "जज फ़ैसला सुना सकते हैं" },
      mediation: { last: "समझौते के लिए मध्यस्थता हुई", next: "समझौते (मध्यस्थता) की बात होगी" },
      adjourned: { last: "सुनवाई आगे बढ़ा दी गई", next: "सुनवाई होगी" },
      charge: { last: "आरोपों पर सुनवाई हुई", next: "आरोप तय करने पर सुनवाई होगी" },
    },
  },
  en: {
    greet: "Hello, I'm Tareekh. Tell me about your case, or send a photo of your court paper.",
    confirm: (p, r, c) => `You said: ${p} versus ${r}, ${c}. Is that right?`,
    choice: (o) => `${o.join(" or ")}?`,
    retry: "I couldn't hear clearly. Please come a little closer and say it again.",
    retryPhoto: "It's still not clear. You can also send a photo of your court paper.",
    notFound: "I couldn't find this case. Please send a photo of the court paper, or say the CNR number.",
    partialCnr: "The CNR number was incomplete. Please say the rest of it slowly.",
    blurry: "The photo isn't clear. Please take it again in good light.",
    no: "Okay, please tell me about your case again.",
    advice: "I can't give legal advice, but I can connect you to free government legal help. Shall I connect you?",
    legalHelp:
      "For free legal help, call 15100. This is the Legal Services Authority helpline. You can also talk to Tele-Law.",
    askPhone: "For a reminder, please say your ten-digit mobile number.",
    badPhone: "The number was incomplete. Please say your ten-digit mobile number again.",
    remindSet: (d) => `Done. I will remind you in the morning, two days before ${d}.`,
    reminderMsg: (c, d) => `Reminder: your case is listed on ${d} at ${c}.`,
    outdated: "eCourts is not responding right now, so this information may be out of date.",
    photoKeyNotSet: "Photo reading is not switched on yet (key not set). Please tell me about your case.",
    needsCheck: "If anything looks different, check your court notice or the court office.",
    next: (d, c) => `Your next date is ${d}, at ${c}.`,
    last: (d, w) => `Last time, on ${d}, ${w}.`,
    nextWhat: (w) => `Next time, ${w}.`,
    disposed: (d) => `Your case was disposed of on ${d}.`,
    noNextDate: "The next date has not been fixed yet.",
    purposes: {
      appearance: { last: "both sides were asked to appear", next: "both sides must appear in court" },
      reply: { last: "the judge gave the other side time to file their reply", next: "the other side has to file their reply" },
      evidence: { last: "witnesses and evidence were heard", next: "witnesses and evidence will be heard" },
      arguments: { last: "lawyers for both sides argued", next: "both sides will argue" },
      judgment: { last: "the judge reserved the decision", next: "the judge may announce the decision" },
      mediation: { last: "both sides tried to settle through mediation", next: "there will be a mediation meeting to try to settle" },
      adjourned: { last: "the hearing was postponed", next: "the hearing will continue" },
      charge: { last: "the court heard arguments on the charges", next: "the court will decide the charges" },
    },
  },
  mr: {
    greet: "नमस्कार, मी तारीख. तुमच्या केसबद्दल बोला, किंवा कोर्टाच्या कागदाचा फोटो पाठवा.",
    confirm: (p, r, c) => `तुम्ही म्हणालात: ${p} विरुद्ध ${r}, ${c}. बरोबर आहे का?`,
    choice: (o) => `${o.join(" की ")}?`,
    retry: "आवाज स्पष्ट आला नाही, थोडं जवळ येऊन पुन्हा बोला.",
    retryPhoto: "आवाज अजूनही स्पष्ट नाही. तुम्ही कोर्टाच्या कागदाचा फोटोही पाठवू शकता.",
    notFound: "ही केस सापडली नाही. कोर्टाच्या कागदाचा फोटो पाठवा, किंवा CNR नंबर सांगा.",
    partialCnr: "CNR नंबर पूर्ण आला नाही. उरलेला भाग पुन्हा हळू सांगा.",
    blurry: "फोटो स्पष्ट नाही, उजेडात पुन्हा काढा.",
    no: "ठीक आहे, केसबद्दल पुन्हा बोला.",
    advice: "मी कायदेशीर सल्ला देऊ शकत नाही, पण मोफत सरकारी कायदेशीर मदत मिळवून देऊ शकतो. जोडू का?",
    legalHelp:
      "मोफत कायदेशीर मदतीसाठी 15100 वर फोन करा. ही विधी सेवा प्राधिकरणाची हेल्पलाइन आहे. तुम्ही टेली-लॉशीही बोलू शकता.",
    askPhone: "रिमाइंडरसाठी तुमचा दहा अंकी मोबाइल नंबर सांगा.",
    badPhone: "नंबर पूर्ण आला नाही. दहा अंकी मोबाइल नंबर पुन्हा सांगा.",
    remindSet: (d) => `ठीक आहे. ${d} च्या दोन दिवस आधी सकाळी आठवण करून देऊ.`,
    reminderMsg: (c, d) => `आठवण: ${d} रोजी ${c} मध्ये तुमच्या केसची तारीख आहे.`,
    outdated: "eCourts सध्या उघडत नाही, ही माहिती जुनी असू शकते.",
    photoKeyNotSet: "फोटो वाचण्याची सुविधा अजून चालू नाही (key not set). कृपया केसबद्दल बोला.",
    needsCheck: "काही वेगळं वाटलं तर कोर्ट नोटीस किंवा कोर्ट ऑफिसमध्ये खात्री करा.",
    next: (d, c) => `तुमची पुढची तारीख ${d} आहे, ${c} मध्ये.`,
    last: (d, w) => `मागच्या वेळी ${d} रोजी ${w}.`,
    nextWhat: (w) => `पुढच्या वेळी ${w}.`,
    disposed: (d) => `तुमची केस ${d} रोजी निकाली निघाली आहे.`,
    noNextDate: "पुढची तारीख अजून ठरलेली नाही.",
    purposes: {
      appearance: { last: "दोन्ही पक्षांना हजर राहायचे होते", next: "दोन्ही पक्षांनी कोर्टात हजर राहायचे आहे" },
      reply: { last: "न्यायाधीशांनी दुसऱ्या पक्षाला उत्तर देण्यासाठी वेळ दिला", next: "दुसऱ्या पक्षाला आपले उत्तर द्यायचे आहे" },
      evidence: { last: "साक्ष आणि पुरावे ऐकले गेले", next: "साक्ष आणि पुरावे सादर होतील" },
      arguments: { last: "दोन्ही वकिलांनी युक्तिवाद केला", next: "दोन्ही बाजूंचा युक्तिवाद होईल" },
      judgment: { last: "निर्णय राखून ठेवला गेला", next: "न्यायाधीश निर्णय देऊ शकतात" },
      mediation: { last: "तडजोडीसाठी मध्यस्थी झाली", next: "तडजोडीसाठी मध्यस्थी बैठक होईल" },
      adjourned: { last: "सुनावणी पुढे ढकलली गेली", next: "सुनावणी होईल" },
      charge: { last: "आरोपांवर सुनावणी झाली", next: "आरोप निश्चित करण्यावर सुनावणी होईल" },
    },
  },
  bn: {
    greet: "নমস্কার, আমি তারিখ। আপনার মামলার কথা বলুন, অথবা কোর্টের কাগজের ছবি পাঠান।",
    confirm: (p, r, c) => `আপনি বললেন: ${p} বনাম ${r}, ${c}। ঠিক আছে?`,
    choice: (o) => `${o.join(" না ")}?`,
    retry: "আওয়াজ পরিষ্কার আসেনি, একটু কাছে এসে আবার বলুন।",
    retryPhoto: "আওয়াজ এখনও পরিষ্কার নয়। আপনি কোর্টের কাগজের ছবিও পাঠাতে পারেন।",
    notFound: "এই মামলাটি পাওয়া যায়নি। কোর্টের কাগজের ছবি পাঠান, অথবা CNR নম্বর বলুন।",
    partialCnr: "CNR নম্বর পুরো আসেনি। বাকি অংশটা আবার ধীরে বলুন।",
    blurry: "ছবি পরিষ্কার নয়, আলোতে আবার তুলুন।",
    no: "ঠিক আছে, মামলার কথা আবার বলুন।",
    advice: "আমি আইনি পরামর্শ দিতে পারি না, কিন্তু বিনামূল্যে সরকারি আইনি সাহায্যের সঙ্গে যোগাযোগ করিয়ে দিতে পারি। যোগ করব?",
    legalHelp:
      "বিনামূল্যে আইনি সাহায্যের জন্য 15100 নম্বরে ফোন করুন। এটি আইনি পরিষেবা কর্তৃপক্ষের হেল্পলাইন। আপনি টেলি-ল-এর সঙ্গেও কথা বলতে পারেন।",
    askPhone: "রিমাইন্ডারের জন্য আপনার দশ সংখ্যার মোবাইল নম্বর বলুন।",
    badPhone: "নম্বর পুরো আসেনি। দশ সংখ্যার মোবাইল নম্বর আবার বলুন।",
    remindSet: (d) => `ঠিক আছে। ${d} তারিখের দুই দিন আগে সকালে মনে করিয়ে দেব।`,
    reminderMsg: (c, d) => `মনে করিয়ে দিচ্ছি: ${d} তারিখে ${c}-এ আপনার মামলার তারিখ আছে।`,
    outdated: "eCourts এখন খুলছে না, এই তথ্য পুরনো হতে পারে।",
    photoKeyNotSet: "ছবি পড়ার সুবিধা এখনও চালু নেই (key not set)। দয়া করে মামলার কথা বলুন।",
    needsCheck: "কিছু আলাদা মনে হলে কোর্টের নোটিস বা কোর্ট অফিসে মিলিয়ে নিন।",
    next: (d, c) => `আপনার পরের তারিখ ${d}, ${c}-এ।`,
    last: (d, w) => `গতবার ${d} তারিখে ${w}।`,
    nextWhat: (w) => `পরের বার ${w}।`,
    disposed: (d) => `আপনার মামলা ${d} তারিখে নিষ্পত্তি হয়ে গেছে।`,
    noNextDate: "পরের তারিখ এখনও ঠিক হয়নি।",
    purposes: {
      appearance: { last: "দুই পক্ষকে হাজির হতে বলা হয়েছিল", next: "দুই পক্ষকে কোর্টে হাজির হতে হবে" },
      reply: { last: "বিচারক অন্য পক্ষকে জবাব দেওয়ার সময় দিয়েছেন", next: "অন্য পক্ষকে তাদের জবাব দিতে হবে" },
      evidence: { last: "সাক্ষী আর প্রমাণ শোনা হয়েছে", next: "সাক্ষী আর প্রমাণ শোনা হবে" },
      arguments: { last: "দুই পক্ষের উকিল সওয়াল করেছেন", next: "দুই পক্ষের সওয়াল-জবাব হবে" },
      judgment: { last: "রায় সংরক্ষিত রাখা হয়েছে", next: "বিচারক রায় দিতে পারেন" },
      mediation: { last: "মীমাংসার জন্য মধ্যস্থতা হয়েছে", next: "মীমাংসার জন্য মধ্যস্থতার বৈঠক হবে" },
      adjourned: { last: "শুনানি পিছিয়ে দেওয়া হয়েছে", next: "শুনানি হবে" },
      charge: { last: "অভিযোগ নিয়ে শুনানি হয়েছে", next: "অভিযোগ গঠনের শুনানি হবে" },
    },
  },
  ta: {
    greet: "வணக்கம், நான் தாரீக். உங்கள் வழக்கைப் பற்றிச் சொல்லுங்கள், அல்லது நீதிமன்ற காகிதத்தின் புகைப்படத்தை அனுப்புங்கள்.",
    confirm: (p, r, c) => `நீங்கள் சொன்னது: ${p} எதிர் ${r}, ${c}. சரியா?`,
    choice: (o) => `${o.join(" அல்லது ")}?`,
    retry: "குரல் தெளிவாக இல்லை, கொஞ்சம் அருகில் வந்து மீண்டும் சொல்லுங்கள்.",
    retryPhoto: "குரல் இன்னும் தெளிவாக இல்லை. நீதிமன்ற காகிதத்தின் புகைப்படத்தையும் அனுப்பலாம்.",
    notFound: "இந்த வழக்கு கிடைக்கவில்லை. நீதிமன்ற காகிதத்தின் புகைப்படத்தை அனுப்புங்கள், அல்லது CNR எண்ணைச் சொல்லுங்கள்.",
    partialCnr: "CNR எண் முழுமையாக வரவில்லை. மீதிப் பகுதியை மெதுவாக மீண்டும் சொல்லுங்கள்.",
    blurry: "புகைப்படம் தெளிவாக இல்லை, வெளிச்சத்தில் மீண்டும் எடுங்கள்.",
    no: "சரி, வழக்கைப் பற்றி மீண்டும் சொல்லுங்கள்.",
    advice: "என்னால் சட்ட ஆலோசனை தர முடியாது, ஆனால் இலவச அரசு சட்ட உதவியுடன் இணைக்க முடியும். இணைக்கட்டுமா?",
    legalHelp:
      "இலவச சட்ட உதவிக்கு 15100 என்ற எண்ணை அழையுங்கள். இது சட்டப் பணிகள் ஆணையத்தின் உதவி எண். டெலி-லா சேவையுடனும் பேசலாம்.",
    askPhone: "நினைவூட்டலுக்கு உங்கள் பத்து இலக்க மொபைல் எண்ணைச் சொல்லுங்கள்.",
    badPhone: "எண் முழுமையாக வரவில்லை. பத்து இலக்க மொபைல் எண்ணை மீண்டும் சொல்லுங்கள்.",
    remindSet: (d) => `சரி. ${d} தேதிக்கு இரண்டு நாள் முன்பு காலையில் நினைவூட்டுவோம்.`,
    reminderMsg: (c, d) => `நினைவூட்டல்: ${d} அன்று ${c}-இல் உங்கள் வழக்கு விசாரணை உள்ளது.`,
    outdated: "eCourts இப்போது திறக்கவில்லை, இந்தத் தகவல் பழையதாக இருக்கலாம்.",
    photoKeyNotSet: "புகைப்படம் படிக்கும் வசதி இன்னும் இயக்கப்படவில்லை (key not set). வழக்கைப் பற்றிச் சொல்லுங்கள்.",
    needsCheck: "ஏதாவது வேறுபாடு தெரிந்தால் நீதிமன்ற அறிவிப்பு அல்லது நீதிமன்ற அலுவலகத்தில் சரிபார்க்கவும்.",
    next: (d, c) => `உங்கள் அடுத்த விசாரணை தேதி ${d}, ${c}-இல்.`,
    last: (d, w) => `கடந்த முறை ${d} அன்று ${w}.`,
    nextWhat: (w) => `அடுத்த முறை ${w}.`,
    disposed: (d) => `உங்கள் வழக்கு ${d} அன்று முடிந்துவிட்டது.`,
    noNextDate: "அடுத்த தேதி இன்னும் முடிவாகவில்லை.",
    purposes: {
      appearance: { last: "இரு தரப்பினரும் ஆஜராக வேண்டியிருந்தது", next: "இரு தரப்பினரும் நீதிமன்றத்தில் ஆஜராக வேண்டும்" },
      reply: { last: "நீதிபதி எதிர் தரப்புக்கு பதில் தர நேரம் கொடுத்தார்", next: "எதிர் தரப்பு தங்கள் பதிலைத் தர வேண்டும்" },
      evidence: { last: "சாட்சிகளும் ஆதாரங்களும் விசாரிக்கப்பட்டன", next: "சாட்சிகளும் ஆதாரங்களும் விசாரிக்கப்படும்" },
      arguments: { last: "இரு தரப்பு வழக்கறிஞர்களும் வாதாடினர்", next: "இரு தரப்பும் வாதாடும்" },
      judgment: { last: "தீர்ப்பு ஒத்திவைக்கப்பட்டது", next: "நீதிபதி தீர்ப்பு சொல்லலாம்" },
      mediation: { last: "சமரசத்துக்காக மத்தியஸ்தம் நடந்தது", next: "சமரசத்துக்கான மத்தியஸ்தக் கூட்டம் நடக்கும்" },
      adjourned: { last: "விசாரணை ஒத்திவைக்கப்பட்டது", next: "விசாரணை நடக்கும்" },
      charge: { last: "குற்றச்சாட்டுகள் மீது விசாரணை நடந்தது", next: "குற்றச்சாட்டுகளை முடிவு செய்ய விசாரணை நடக்கும்" },
    },
  },
};

export function phrases(lang: Lang): Phrases {
  return PHRASES[phraseLang(lang)];
}

export type UiLabels = {
  tapToSpeak: string;
  listening: string;
  thinking: string;
  photo: string;
  replay: string;
  remind: string;
  legalHelp: string;
  yes: string;
  no: string;
  nextDate: string;
  sampleData: string;
  myCases: string;
  newQuestion: string;
  youSaid: string;
  tryDemo: string;
  source: string;
};

export const UI: Record<PhraseLang, UiLabels> = {
  hi: {
    tapToSpeak: "बोलने के लिए दबाएँ",
    listening: "सुन रहा हूँ… रोकने के लिए दबाएँ",
    thinking: "देख रहा हूँ…",
    photo: "कोर्ट नोटिस की फ़ोटो",
    replay: "फिर सुनें",
    remind: "याद दिलाएँ",
    legalHelp: "मुफ़्त क़ानूनी मदद",
    yes: "हाँ",
    no: "नहीं",
    nextDate: "अगली तारीख़",
    sampleData: "नमूना डेटा",
    myCases: "मेरे केस",
    newQuestion: "नया सवाल",
    youSaid: "आपने कहा",
    tryDemo: "माइक नहीं है? यह बोलकर देखें",
    source: "स्रोत",
  },
  en: {
    tapToSpeak: "Tap to speak",
    listening: "Listening… tap to stop",
    thinking: "Looking it up…",
    photo: "Photo of court notice",
    replay: "Replay",
    remind: "Remind me",
    legalHelp: "Free legal help",
    yes: "Yes",
    no: "No",
    nextDate: "Next date",
    sampleData: "Sample data",
    myCases: "My cases",
    newQuestion: "New question",
    youSaid: "You said",
    tryDemo: "No mic? Try saying",
    source: "Source",
  },
  mr: {
    tapToSpeak: "बोलण्यासाठी दाबा",
    listening: "ऐकत आहे… थांबवण्यासाठी दाबा",
    thinking: "पाहत आहे…",
    photo: "कोर्ट नोटीसचा फोटो",
    replay: "पुन्हा ऐका",
    remind: "आठवण करा",
    legalHelp: "मोफत कायदेशीर मदत",
    yes: "हो",
    no: "नाही",
    nextDate: "पुढची तारीख",
    sampleData: "नमुना डेटा",
    myCases: "माझ्या केसेस",
    newQuestion: "नवीन प्रश्न",
    youSaid: "तुम्ही म्हणालात",
    tryDemo: "माइक नाही? हे बोलून पाहा",
    source: "स्रोत",
  },
  bn: {
    tapToSpeak: "বলতে চাপুন",
    listening: "শুনছি… থামাতে চাপুন",
    thinking: "দেখছি…",
    photo: "কোর্টের নোটিসের ছবি",
    replay: "আবার শুনুন",
    remind: "মনে করিয়ে দিন",
    legalHelp: "বিনামূল্যে আইনি সাহায্য",
    yes: "হ্যাঁ",
    no: "না",
    nextDate: "পরের তারিখ",
    sampleData: "নমুনা তথ্য",
    myCases: "আমার মামলা",
    newQuestion: "নতুন প্রশ্ন",
    youSaid: "আপনি বললেন",
    tryDemo: "মাইক নেই? এটা বলে দেখুন",
    source: "সূত্র",
  },
  ta: {
    tapToSpeak: "பேச அழுத்தவும்",
    listening: "கேட்கிறேன்… நிறுத்த அழுத்தவும்",
    thinking: "பார்க்கிறேன்…",
    photo: "நீதிமன்ற அறிவிப்பின் புகைப்படம்",
    replay: "மீண்டும் கேள்",
    remind: "நினைவூட்டு",
    legalHelp: "இலவச சட்ட உதவி",
    yes: "ஆம்",
    no: "இல்லை",
    nextDate: "அடுத்த தேதி",
    sampleData: "மாதிரி தரவு",
    myCases: "என் வழக்குகள்",
    newQuestion: "புதிய கேள்வி",
    youSaid: "நீங்கள் சொன்னது",
    tryDemo: "மைக் இல்லையா? இதைச் சொல்லிப் பாருங்கள்",
    source: "ஆதாரம்",
  },
};

export function ui(lang: Lang): UiLabels {
  return UI[phraseLang(lang)];
}
