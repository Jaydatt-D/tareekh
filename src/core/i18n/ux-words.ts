// Words for the app's smaller helpers, in all ten languages: undoing a change
// made by voice, the offline note, the labels on the two mics, reading a page
// aloud, larger text, the first-visit intro, and the ready-made notes a lawyer
// can send (in the client's language).

import type { Lang } from "@/core/domain/types";

export type UxWords = {
  /** The button that takes back a change just made by voice. */
  undo: string;
  undone: string;
  undoFailed: string;
  /** Shown while the phone is offline: the page is the one kept from the last visit. */
  offlineCopy: string;
  /** The chat's mic: questions about a case. */
  chatMic: string;
  /** The page mic: commands for the page on screen. */
  commandsMic: string;
  readPage: string;
  stopReading: string;
  largerText: string;
  /** The first visit's three steps; shown once. */
  intro: { title: string; steps: [string, string][]; done: string };
};

export const UX_WORDS: Record<Lang, UxWords> = {
  en: {
    undo: "Undo",
    undone: "Undone.",
    undoFailed: "Couldn't undo that.",
    offlineCopy: "You're offline. This is the page as it was on your last visit.",
    chatMic: "Ask about your case",
    commandsMic: "Commands for this page",
    readPage: "Read this page",
    stopReading: "Stop reading",
    largerText: "Larger text",
    intro: {
      title: "Tareekh in three steps",
      steps: [
        ["Ask", "Speak or type your question, in your language."],
        ["See your date", "Your next court date, where to go and what to bring."],
        ["Get reminders", "A reminder before each hearing, on your case page or on Telegram."],
      ],
      done: "Got it",
    },
  },
  hi: {
    undo: "वापस लें",
    undone: "वापस ले लिया।",
    undoFailed: "वापस नहीं ले पाए।",
    offlineCopy: "इंटरनेट नहीं है। यह पेज वैसा ही है जैसा पिछली बार खोला था।",
    chatMic: "अपने केस के बारे में पूछें",
    commandsMic: "इस पेज के लिए बोलकर आदेश",
    readPage: "यह पेज पढ़कर सुनाएँ",
    stopReading: "पढ़ना रोकें",
    largerText: "बड़े अक्षर",
    intro: {
      title: "तारीख़, तीन कदम में",
      steps: [
        ["पूछें", "अपना सवाल बोलें या लिखें, अपनी भाषा में।"],
        ["तारीख़ देखें", "अगली तारीख़, कहाँ जाना है और क्या साथ ले जाना है।"],
        ["याद दिलाना", "हर सुनवाई से पहले याद, आपके केस के पेज पर या Telegram पर।"],
      ],
      done: "ठीक है",
    },
  },
  bn: {
    undo: "ফিরিয়ে নিন",
    undone: "ফিরিয়ে নেওয়া হয়েছে।",
    undoFailed: "ফিরিয়ে নেওয়া গেল না।",
    offlineCopy: "ইন্টারনেট নেই। শেষবার যেমন দেখেছিলেন, পাতাটি তেমনই আছে।",
    chatMic: "আপনার মামলা নিয়ে জিজ্ঞাসা করুন",
    commandsMic: "এই পাতার জন্য বলে নির্দেশ দিন",
    readPage: "এই পাতা পড়ে শোনান",
    stopReading: "পড়া থামান",
    largerText: "বড় লেখা",
    intro: {
      title: "তিন ধাপে তারিখ",
      steps: [
        ["জিজ্ঞাসা করুন", "নিজের ভাষায় প্রশ্নটি বলুন বা লিখুন।"],
        ["তারিখ দেখুন", "পরের তারিখ, কোথায় যেতে হবে আর কী নিয়ে যেতে হবে।"],
        ["মনে করিয়ে দেওয়া", "প্রতিটি শুনানির আগে মনে করিয়ে দেওয়া, মামলার পাতায় বা Telegram-এ।"],
      ],
      done: "বুঝেছি",
    },
  },
  ta: {
    undo: "திரும்பப் பெறு",
    undone: "திரும்பப் பெறப்பட்டது.",
    undoFailed: "திரும்பப் பெற முடியவில்லை.",
    offlineCopy: "இணையம் இல்லை. கடைசியாகப் பார்த்தபோது இருந்தபடியே இந்தப் பக்கம் உள்ளது.",
    chatMic: "உங்கள் வழக்கைப் பற்றிக் கேளுங்கள்",
    commandsMic: "இந்தப் பக்கத்துக்கான குரல் கட்டளைகள்",
    readPage: "இந்தப் பக்கத்தைப் படித்துக் காட்டு",
    stopReading: "படிப்பதை நிறுத்து",
    largerText: "பெரிய எழுத்து",
    intro: {
      title: "மூன்று படிகளில் தாரீக்",
      steps: [
        ["கேளுங்கள்", "உங்கள் மொழியில் கேள்வியைப் பேசுங்கள் அல்லது எழுதுங்கள்."],
        ["தேதியைப் பாருங்கள்", "அடுத்த விசாரணை தேதி, எங்கே போக வேண்டும், என்ன கொண்டு போக வேண்டும்."],
        ["நினைவூட்டல் பெறுங்கள்", "ஒவ்வொரு விசாரணைக்கும் முன் நினைவூட்டல், வழக்குப் பக்கத்தில் அல்லது Telegram-இல்."],
      ],
      done: "சரி",
    },
  },
  mr: {
    undo: "मागे घ्या",
    undone: "मागे घेतले.",
    undoFailed: "मागे घेता आले नाही.",
    offlineCopy: "इंटरनेट नाही. हे पान मागच्या वेळी उघडले होते तसेच आहे.",
    chatMic: "तुमच्या केसबद्दल विचारा",
    commandsMic: "या पानासाठी बोलून आदेश",
    readPage: "हे पान वाचून दाखवा",
    stopReading: "वाचणे थांबवा",
    largerText: "मोठी अक्षरे",
    intro: {
      title: "तीन पायऱ्यांत तारीख",
      steps: [
        ["विचारा", "तुमच्या भाषेत प्रश्न बोला किंवा लिहा."],
        ["तारीख पाहा", "पुढची तारीख, कुठे जायचे आणि काय घेऊन जायचे."],
        ["आठवण मिळवा", "प्रत्येक सुनावणीआधी आठवण, तुमच्या केसच्या पानावर किंवा Telegram वर."],
      ],
      done: "ठीक आहे",
    },
  },
  te: {
    undo: "వెనక్కి తీసుకో",
    undone: "వెనక్కి తీసుకున్నాం.",
    undoFailed: "వెనక్కి తీసుకోలేకపోయాం.",
    offlineCopy: "ఇంటర్నెట్ లేదు. మీరు చివరిసారి చూసినప్పుడు ఉన్నట్టే ఈ పేజీ ఉంది.",
    chatMic: "మీ కేసు గురించి అడగండి",
    commandsMic: "ఈ పేజీకి మాటతో ఆదేశాలు",
    readPage: "ఈ పేజీని చదివి వినిపించు",
    stopReading: "చదవడం ఆపు",
    largerText: "పెద్ద అక్షరాలు",
    intro: {
      title: "మూడు అడుగుల్లో తారీఖ్",
      steps: [
        ["అడగండి", "మీ భాషలో ప్రశ్నను చెప్పండి లేదా రాయండి."],
        ["తేదీ చూడండి", "తదుపరి విచారణ తేదీ, ఎక్కడికి వెళ్ళాలి, ఏం తీసుకెళ్ళాలి."],
        ["గుర్తు చేయించుకోండి", "ప్రతి విచారణకు ముందు గుర్తు, కేసు పేజీలో లేదా Telegram‌లో."],
      ],
      done: "సరే",
    },
  },
  gu: {
    undo: "પાછું લો",
    undone: "પાછું લીધું.",
    undoFailed: "પાછું લઈ શકાયું નહીં.",
    offlineCopy: "ઇન્ટરનેટ નથી. આ પાનું છેલ્લી વાર ખોલ્યું હતું તેવું જ છે.",
    chatMic: "તમારા કેસ વિશે પૂછો",
    commandsMic: "આ પાના માટે બોલીને આદેશ",
    readPage: "આ પાનું વાંચી સંભળાવો",
    stopReading: "વાંચવાનું બંધ કરો",
    largerText: "મોટા અક્ષર",
    intro: {
      title: "ત્રણ પગલાંમાં તારીખ",
      steps: [
        ["પૂછો", "તમારી ભાષામાં સવાલ બોલો કે લખો."],
        ["તારીખ જુઓ", "આગલી તારીખ, ક્યાં જવું અને શું સાથે લઈ જવું."],
        ["યાદ મેળવો", "દરેક સુનાવણી પહેલાં યાદ, તમારા કેસના પાને કે Telegram પર."],
      ],
      done: "સમજાયું",
    },
  },
  kn: {
    undo: "ಹಿಂಪಡೆಯಿರಿ",
    undone: "ಹಿಂಪಡೆಯಲಾಗಿದೆ.",
    undoFailed: "ಹಿಂಪಡೆಯಲು ಆಗಲಿಲ್ಲ.",
    offlineCopy: "ಇಂಟರ್ನೆಟ್ ಇಲ್ಲ. ನೀವು ಕೊನೆಯ ಬಾರಿ ನೋಡಿದಂತೆಯೇ ಈ ಪುಟ ಇದೆ.",
    chatMic: "ನಿಮ್ಮ ಪ್ರಕರಣದ ಬಗ್ಗೆ ಕೇಳಿ",
    commandsMic: "ಈ ಪುಟಕ್ಕೆ ಧ್ವನಿ ಆದೇಶಗಳು",
    readPage: "ಈ ಪುಟವನ್ನು ಓದಿ ಹೇಳಿ",
    stopReading: "ಓದುವುದನ್ನು ನಿಲ್ಲಿಸಿ",
    largerText: "ದೊಡ್ಡ ಅಕ್ಷರ",
    intro: {
      title: "ಮೂರು ಹೆಜ್ಜೆಗಳಲ್ಲಿ ತಾರೀಖ್",
      steps: [
        ["ಕೇಳಿ", "ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ಪ್ರಶ್ನೆಯನ್ನು ಹೇಳಿ ಅಥವಾ ಬರೆಯಿರಿ."],
        ["ದಿನಾಂಕ ನೋಡಿ", "ಮುಂದಿನ ವಿಚಾರಣೆ ದಿನಾಂಕ, ಎಲ್ಲಿಗೆ ಹೋಗಬೇಕು, ಏನು ತೆಗೆದುಕೊಂಡು ಹೋಗಬೇಕು."],
        ["ನೆನಪು ಪಡೆಯಿರಿ", "ಪ್ರತಿ ವಿಚಾರಣೆಗೆ ಮೊದಲು ನೆನಪು, ಪ್ರಕರಣದ ಪುಟದಲ್ಲಿ ಅಥವಾ Telegram‌ನಲ್ಲಿ."],
      ],
      done: "ಸರಿ",
    },
  },
  ml: {
    undo: "പിൻവലിക്കുക",
    undone: "പിൻവലിച്ചു.",
    undoFailed: "പിൻവലിക്കാൻ കഴിഞ്ഞില്ല.",
    offlineCopy: "ഇന്റർനെറ്റ് ഇല്ല. കഴിഞ്ഞ തവണ കണ്ടതുപോലെയാണ് ഈ പേജ്.",
    chatMic: "നിങ്ങളുടെ കേസിനെക്കുറിച്ച് ചോദിക്കൂ",
    commandsMic: "ഈ പേജിനുള്ള ശബ്ദ നിർദ്ദേശങ്ങൾ",
    readPage: "ഈ പേജ് വായിച്ചു കേൾപ്പിക്കൂ",
    stopReading: "വായന നിർത്തൂ",
    largerText: "വലിയ അക്ഷരം",
    intro: {
      title: "മൂന്ന് ചുവടുകളിൽ താരീഖ്",
      steps: [
        ["ചോദിക്കൂ", "നിങ്ങളുടെ ഭാഷയിൽ ചോദ്യം പറയൂ അല്ലെങ്കിൽ എഴുതൂ."],
        ["തീയതി കാണൂ", "അടുത്ത ഹിയറിങ് തീയതി, എവിടെ പോകണം, എന്ത് കൊണ്ടുപോകണം."],
        ["ഓർമ്മപ്പെടുത്തൽ", "ഓരോ ഹിയറിങ്ങിനും മുമ്പ് ഓർമ്മപ്പെടുത്തൽ, കേസ് പേജിലോ Telegram-ലോ."],
      ],
      done: "ശരി",
    },
  },
  pa: {
    undo: "ਵਾਪਸ ਲਓ",
    undone: "ਵਾਪਸ ਲੈ ਲਿਆ।",
    undoFailed: "ਵਾਪਸ ਨਹੀਂ ਲੈ ਸਕੇ।",
    offlineCopy: "ਇੰਟਰਨੈੱਟ ਨਹੀਂ ਹੈ। ਇਹ ਸਫ਼ਾ ਓਹੀ ਹੈ ਜੋ ਪਿਛਲੀ ਵਾਰ ਖੋਲ੍ਹਿਆ ਸੀ।",
    chatMic: "ਆਪਣੇ ਕੇਸ ਬਾਰੇ ਪੁੱਛੋ",
    commandsMic: "ਇਸ ਸਫ਼ੇ ਲਈ ਬੋਲ ਕੇ ਹੁਕਮ",
    readPage: "ਇਹ ਸਫ਼ਾ ਪੜ੍ਹ ਕੇ ਸੁਣਾਓ",
    stopReading: "ਪੜ੍ਹਨਾ ਰੋਕੋ",
    largerText: "ਵੱਡੇ ਅੱਖਰ",
    intro: {
      title: "ਤਿੰਨ ਕਦਮਾਂ ਵਿੱਚ ਤਾਰੀਖ਼",
      steps: [
        ["ਪੁੱਛੋ", "ਆਪਣੀ ਭਾਸ਼ਾ ਵਿੱਚ ਸਵਾਲ ਬੋਲੋ ਜਾਂ ਲਿਖੋ।"],
        ["ਤਾਰੀਖ਼ ਵੇਖੋ", "ਅਗਲੀ ਤਾਰੀਖ਼, ਕਿੱਥੇ ਜਾਣਾ ਹੈ ਅਤੇ ਕੀ ਨਾਲ ਲੈ ਕੇ ਜਾਣਾ ਹੈ।"],
        ["ਯਾਦ ਦਿਵਾਉਣਾ", "ਹਰ ਸੁਣਵਾਈ ਤੋਂ ਪਹਿਲਾਂ ਯਾਦ, ਕੇਸ ਦੇ ਸਫ਼ੇ ਤੇ ਜਾਂ Telegram ਤੇ।"],
      ],
      done: "ਠੀਕ ਹੈ",
    },
  },
};

/** Ready-made notes a lawyer can start from, written in the client's language; the lawyer edits them before sending. */
export type NoteTemplate = { key: "docs" | "moved" | "no_need" | "call"; label: string };
export const NOTE_TEMPLATES: NoteTemplate[] = [
  { key: "docs", label: "Bring documents" },
  { key: "moved", label: "Hearing moved" },
  { key: "no_need", label: "No need to come" },
  { key: "call", label: "Call me" },
];

export const NOTE_TEXT: Record<Lang, Record<NoteTemplate["key"], string>> = {
  en: {
    docs: "Please bring these documents to the next hearing: ",
    moved: "Your hearing date has changed. The new date is ",
    no_need: "You don't need to come to court for the next hearing. Your lawyer will be there.",
    call: "Please call me when you can.",
  },
  hi: {
    docs: "अगली सुनवाई में ये कागज़ साथ लाएँ: ",
    moved: "आपकी सुनवाई की तारीख़ बदल गई है। नई तारीख़ है: ",
    no_need: "अगली सुनवाई में आपको कोर्ट आने की ज़रूरत नहीं है। आपके वकील वहाँ रहेंगे।",
    call: "जब हो सके, मुझे फ़ोन करें।",
  },
  bn: {
    docs: "পরের শুনানিতে এই কাগজগুলো সঙ্গে আনুন: ",
    moved: "আপনার শুনানির তারিখ বদলেছে। নতুন তারিখ: ",
    no_need: "পরের শুনানিতে আপনাকে আদালতে আসতে হবে না। আপনার উকিল সেখানে থাকবেন।",
    call: "সময় পেলে আমাকে ফোন করুন।",
  },
  ta: {
    docs: "அடுத்த விசாரணைக்கு இந்த ஆவணங்களைக் கொண்டு வாருங்கள்: ",
    moved: "உங்கள் விசாரணை தேதி மாறியுள்ளது. புதிய தேதி: ",
    no_need: "அடுத்த விசாரணைக்கு நீங்கள் நீதிமன்றம் வர வேண்டியதில்லை. உங்கள் வழக்கறிஞர் அங்கே இருப்பார்.",
    call: "நேரம் கிடைக்கும்போது எனக்கு அழையுங்கள்.",
  },
  mr: {
    docs: "पुढच्या सुनावणीला ही कागदपत्रे घेऊन या: ",
    moved: "तुमच्या सुनावणीची तारीख बदलली आहे. नवी तारीख: ",
    no_need: "पुढच्या सुनावणीला तुम्हाला कोर्टात यायची गरज नाही. तुमचे वकील तिथे असतील.",
    call: "वेळ मिळेल तेव्हा मला फोन करा.",
  },
  te: {
    docs: "తదుపరి విచారణకు ఈ పత్రాలు తీసుకురండి: ",
    moved: "మీ విచారణ తేదీ మారింది. కొత్త తేదీ: ",
    no_need: "తదుపరి విచారణకు మీరు కోర్టుకు రావాల్సిన అవసరం లేదు. మీ న్యాయవాది అక్కడ ఉంటారు.",
    call: "వీలైనప్పుడు నాకు ఫోన్ చేయండి.",
  },
  gu: {
    docs: "આગલી સુનાવણીમાં આ કાગળો સાથે લાવો: ",
    moved: "તમારી સુનાવણીની તારીખ બદલાઈ છે. નવી તારીખ: ",
    no_need: "આગલી સુનાવણીમાં તમારે કોર્ટમાં આવવાની જરૂર નથી. તમારા વકીલ ત્યાં હાજર રહેશે.",
    call: "સમય મળે ત્યારે મને ફોન કરજો.",
  },
  kn: {
    docs: "ಮುಂದಿನ ವಿಚಾರಣೆಗೆ ಈ ದಾಖಲೆಗಳನ್ನು ತನ್ನಿ: ",
    moved: "ನಿಮ್ಮ ವಿಚಾರಣೆಯ ದಿನಾಂಕ ಬದಲಾಗಿದೆ. ಹೊಸ ದಿನಾಂಕ: ",
    no_need: "ಮುಂದಿನ ವಿಚಾರಣೆಗೆ ನೀವು ನ್ಯಾಯಾಲಯಕ್ಕೆ ಬರುವ ಅಗತ್ಯವಿಲ್ಲ. ನಿಮ್ಮ ವಕೀಲರು ಅಲ್ಲಿರುತ್ತಾರೆ.",
    call: "ಸಮಯ ಸಿಕ್ಕಾಗ ನನಗೆ ಕರೆ ಮಾಡಿ.",
  },
  ml: {
    docs: "അടുത്ത ഹിയറിങ്ങിന് ഈ രേഖകൾ കൊണ്ടുവരൂ: ",
    moved: "നിങ്ങളുടെ ഹിയറിങ് തീയതി മാറി. പുതിയ തീയതി: ",
    no_need: "അടുത്ത ഹിയറിങ്ങിന് നിങ്ങൾ കോടതിയിൽ വരേണ്ടതില്ല. നിങ്ങളുടെ വക്കീൽ അവിടെ ഉണ്ടാകും.",
    call: "സമയം കിട്ടുമ്പോൾ എന്നെ വിളിക്കൂ.",
  },
  pa: {
    docs: "ਅਗਲੀ ਸੁਣਵਾਈ ਤੇ ਇਹ ਕਾਗਜ਼ ਨਾਲ ਲਿਆਓ: ",
    moved: "ਤੁਹਾਡੀ ਸੁਣਵਾਈ ਦੀ ਤਾਰੀਖ਼ ਬਦਲ ਗਈ ਹੈ। ਨਵੀਂ ਤਾਰੀਖ਼: ",
    no_need: "ਅਗਲੀ ਸੁਣਵਾਈ ਤੇ ਤੁਹਾਨੂੰ ਅਦਾਲਤ ਆਉਣ ਦੀ ਲੋੜ ਨਹੀਂ। ਤੁਹਾਡੇ ਵਕੀਲ ਉੱਥੇ ਹੋਣਗੇ।",
    call: "ਜਦੋਂ ਹੋ ਸਕੇ, ਮੈਨੂੰ ਫ਼ੋਨ ਕਰੋ।",
  },
};
