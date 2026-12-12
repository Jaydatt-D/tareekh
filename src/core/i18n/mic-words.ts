// The mic's own words, in every language: hold-to-talk for a noisy room,
// hands-free for a conversation, the Stop button, and what the mic says when
// it stops reopening by itself.

import type { Lang } from "@/core/domain/types";

export type MicWords = {
  /** The mic button in hold mode. */
  holdToTalk: string;
  /** While the button is held. */
  holding: string;
  /** The switch for conversation mode: the mic reopens after a question. */
  handsFree: string;
  /** The mic stopped reopening by itself. */
  tapToTalk: string;
  /** The room measured loud: hold-to-talk is on. */
  noisyRoom: string;
  /** The switch that lets the person talk over Tareekh. */
  headset: string;
  stop: string;
};

export const MIC_WORDS: Record<Lang, MicWords> = {
  en: {
    holdToTalk: "Hold to talk",
    holding: "Speak now. Let go to send",
    handsFree: "Hands-free",
    tapToTalk: "Tap to talk",
    noisyRoom: "It's noisy here. Hold the mic button while you speak.",
    headset: "I'm using a headset",
    stop: "Stop",
  },
  hi: {
    holdToTalk: "दबाकर रखें और बोलें",
    holding: "बोलिए… छोड़ते ही भेज देंगे",
    handsFree: "हैंड्स-फ़्री",
    tapToTalk: "बोलने के लिए दबाएँ",
    noisyRoom: "यहाँ शोर है। बोलते समय माइक का बटन दबाए रखें।",
    headset: "मैंने हेडसेट लगाया है",
    stop: "रोकें",
  },
  bn: {
    holdToTalk: "চেপে ধরে বলুন",
    holding: "বলুন… ছেড়ে দিলেই পাঠানো হবে",
    handsFree: "হ্যান্ডস-ফ্রি",
    tapToTalk: "বলতে চাপুন",
    noisyRoom: "এখানে খুব আওয়াজ। বলার সময় মাইকের বোতাম চেপে ধরে রাখুন।",
    headset: "আমি হেডসেট পরে আছি",
    stop: "থামান",
  },
  ta: {
    holdToTalk: "அழுத்திப் பிடித்துப் பேசுங்கள்",
    holding: "பேசுங்கள்… விட்டதும் அனுப்பப்படும்",
    handsFree: "ஹேண்ட்ஸ்-ஃப்ரீ",
    tapToTalk: "பேச அழுத்துங்கள்",
    noisyRoom: "இங்கே சத்தமாக உள்ளது. பேசும்போது மைக் பொத்தானை அழுத்திப் பிடியுங்கள்.",
    headset: "நான் ஹெட்செட் பயன்படுத்துகிறேன்",
    stop: "நிறுத்து",
  },
  mr: {
    holdToTalk: "दाबून धरा आणि बोला",
    holding: "बोला… सोडताच पाठवले जाईल",
    handsFree: "हँड्स-फ्री",
    tapToTalk: "बोलण्यासाठी दाबा",
    noisyRoom: "इथे गोंगाट आहे. बोलताना माइकचे बटण दाबून धरा.",
    headset: "मी हेडसेट लावला आहे",
    stop: "थांबवा",
  },
  te: {
    holdToTalk: "నొక్కి పట్టి మాట్లాడండి",
    holding: "మాట్లాడండి… వదలగానే పంపుతాం",
    handsFree: "హ్యాండ్స్-ఫ్రీ",
    tapToTalk: "మాట్లాడటానికి నొక్కండి",
    noisyRoom: "ఇక్కడ శబ్దం ఎక్కువగా ఉంది. మాట్లాడేటప్పుడు మైక్ బటన్ నొక్కి పట్టండి.",
    headset: "నేను హెడ్‌సెట్ వాడుతున్నాను",
    stop: "ఆపండి",
  },
  gu: {
    holdToTalk: "દબાવી રાખીને બોલો",
    holding: "બોલો… છોડતાં જ મોકલાશે",
    handsFree: "હેન્ડ્સ-ફ્રી",
    tapToTalk: "બોલવા માટે દબાવો",
    noisyRoom: "અહીં ઘોંઘાટ છે. બોલતી વખતે માઇકનું બટન દબાવી રાખો.",
    headset: "હું હેડસેટ વાપરું છું",
    stop: "રોકો",
  },
  kn: {
    holdToTalk: "ಒತ್ತಿ ಹಿಡಿದು ಮಾತನಾಡಿ",
    holding: "ಮಾತನಾಡಿ… ಬಿಟ್ಟ ಕೂಡಲೇ ಕಳುಹಿಸುತ್ತೇವೆ",
    handsFree: "ಹ್ಯಾಂಡ್ಸ್-ಫ್ರೀ",
    tapToTalk: "ಮಾತನಾಡಲು ಒತ್ತಿ",
    noisyRoom: "ಇಲ್ಲಿ ಗದ್ದಲವಿದೆ. ಮಾತನಾಡುವಾಗ ಮೈಕ್ ಬಟನ್ ಒತ್ತಿ ಹಿಡಿಯಿರಿ.",
    headset: "ನಾನು ಹೆಡ್‌ಸೆಟ್ ಬಳಸುತ್ತಿದ್ದೇನೆ",
    stop: "ನಿಲ್ಲಿಸಿ",
  },
  ml: {
    holdToTalk: "അമർത്തിപ്പിടിച്ച് സംസാരിക്കൂ",
    holding: "സംസാരിക്കൂ… വിട്ടാലുടൻ അയയ്ക്കും",
    handsFree: "ഹാൻഡ്‌സ്-ഫ്രീ",
    tapToTalk: "സംസാരിക്കാൻ അമർത്തുക",
    noisyRoom: "ഇവിടെ ബഹളമുണ്ട്. സംസാരിക്കുമ്പോൾ മൈക്ക് ബട്ടൺ അമർത്തിപ്പിടിക്കുക.",
    headset: "ഞാൻ ഹെഡ്‌സെറ്റ് ഉപയോഗിക്കുന്നു",
    stop: "നിർത്തുക",
  },
  pa: {
    holdToTalk: "ਦਬਾ ਕੇ ਰੱਖੋ ਤੇ ਬੋਲੋ",
    holding: "ਬੋਲੋ… ਛੱਡਦੇ ਹੀ ਭੇਜ ਦਿਆਂਗੇ",
    handsFree: "ਹੈਂਡਜ਼-ਫ਼੍ਰੀ",
    tapToTalk: "ਬੋਲਣ ਲਈ ਦਬਾਓ",
    noisyRoom: "ਇੱਥੇ ਰੌਲਾ ਹੈ। ਬੋਲਦੇ ਸਮੇਂ ਮਾਈਕ ਦਾ ਬਟਨ ਦਬਾ ਕੇ ਰੱਖੋ।",
    headset: "ਮੇਰੇ ਕੋਲ ਹੈੱਡਸੈੱਟ ਲੱਗਾ ਹੈ",
    stop: "ਰੋਕੋ",
  },
};
