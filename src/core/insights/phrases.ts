// "How long this step usually takes", in all ten languages. Always followed
// by notPromise: the figure describes other people's cases, not this one.

import type { Lang } from "@/core/domain/types";

export type DurationPhrases = {
  weeks: (n: number) => string;
  months: (n: number) => string;
  cases: (n: number) => string;
  court: (step: string, span: string, court: string, cases: string) => string;
  all: (step: string, span: string, cases: string) => string;
  notPromise: string;
  notEnough: string;
};

export const DURATION: Record<Lang, DurationPhrases> = {
  en: {
    weeks: (n) => `${n} week${n === 1 ? "" : "s"}`,
    months: (n) => `${n} months`,
    cases: (n) => `${n} finished cases`,
    court: (st, sp, c, k) => `In ${c}, the "${st}" step has usually taken about ${sp}, going by ${k}.`,
    all: (st, sp, k) => `Across courts, the "${st}" step has usually taken about ${sp}, going by ${k}.`,
    notPromise: "That is how long it took others; it is not a promise for your case.",
    notEnough: "There are not enough finished cases yet to say how long this step usually takes.",
  },
  hi: {
    weeks: (n) => `${n} हफ़्ते`,
    months: (n) => `${n} महीने`,
    cases: (n) => `${n} निपटे केसों`,
    court: (st, sp, c, k) => `${c} में "${st}" वाला चरण आमतौर पर लगभग ${sp} चला है, ${k} के हिसाब से।`,
    all: (st, sp, k) => `अलग-अलग कोर्ट में "${st}" वाला चरण आमतौर पर लगभग ${sp} चला है, ${k} के हिसाब से।`,
    notPromise: "यह दूसरों के केस में लगा समय है, आपके केस के लिए कोई वादा नहीं।",
    notEnough: "अभी इतने निपटे केस नहीं हैं कि बताया जा सके कि यह चरण आमतौर पर कितना समय लेता है।",
  },
  mr: {
    weeks: (n) => `${n} आठवडे`,
    months: (n) => `${n} महिने`,
    cases: (n) => `${n} निकाली केसच्या`,
    court: (st, sp, c, k) => `${c} मध्ये "${st}" हा टप्पा साधारण ${sp} चालला आहे, ${k} आधारे.`,
    all: (st, sp, k) => `वेगवेगळ्या कोर्टांत "${st}" हा टप्पा साधारण ${sp} चालला आहे, ${k} आधारे.`,
    notPromise: "इतरांना लागलेला हा वेळ आहे; तुमच्या केससाठी हे वचन नाही.",
    notEnough: "हा टप्पा साधारण किती वेळ घेतो हे सांगण्याइतक्या निकाली केस अजून नाहीत.",
  },
  bn: {
    weeks: (n) => `${n} সপ্তাহ`,
    months: (n) => `${n} মাস`,
    cases: (n) => `${n}টি নিষ্পত্তি হওয়া মামলা`,
    court: (st, sp, c, k) => `${c}-এ "${st}" ধাপটি সাধারণত প্রায় ${sp} চলেছে, ${k} দেখে।`,
    all: (st, sp, k) => `বিভিন্ন আদালতে "${st}" ধাপটি সাধারণত প্রায় ${sp} চলেছে, ${k} দেখে।`,
    notPromise: "এটা অন্যদের যতটা সময় লেগেছে; আপনার মামলার জন্য কোনো প্রতিশ্রুতি নয়।",
    notEnough: "এই ধাপে সাধারণত কত সময় লাগে তা বলার মতো যথেষ্ট নিষ্পত্তি হওয়া মামলা এখনও নেই।",
  },
  ta: {
    weeks: (n) => `${n} வாரம்`,
    months: (n) => `${n} மாதம்`,
    cases: (n) => `${n} முடிந்த வழக்குகள்`,
    court: (st, sp, c, k) => `${c} இல் "${st}" கட்டம் பொதுவாக சுமார் ${sp} எடுத்துள்ளது, ${k} அடிப்படையில்.`,
    all: (st, sp, k) => `பல நீதிமன்றங்களில் "${st}" கட்டம் பொதுவாக சுமார் ${sp} எடுத்துள்ளது, ${k} அடிப்படையில்.`,
    notPromise: "இது மற்றவர்களுக்கு ஆன நேரம்; உங்கள் வழக்குக்கு வாக்குறுதி அல்ல.",
    notEnough: "இந்தக் கட்டம் பொதுவாக எவ்வளவு நாள் எடுக்கும் என்று சொல்லப் போதுமான முடிந்த வழக்குகள் இன்னும் இல்லை.",
  },
  te: {
    weeks: (n) => `${n} వారాలు`,
    months: (n) => `${n} నెలలు`,
    cases: (n) => `${n} ముగిసిన కేసుల`,
    court: (st, sp, c, k) => `${c} లో "${st}" దశకు సాధారణంగా సుమారు ${sp} పట్టింది, ${k} ఆధారంగా.`,
    all: (st, sp, k) => `వివిధ కోర్టుల్లో "${st}" దశకు సాధారణంగా సుమారు ${sp} పట్టింది, ${k} ఆధారంగా.`,
    notPromise: "ఇది ఇతరులకు పట్టిన సమయం; మీ కేసుకు హామీ కాదు.",
    notEnough: "ఈ దశకు సాధారణంగా ఎంత సమయం పడుతుందో చెప్పడానికి సరిపడా ముగిసిన కేసులు ఇంకా లేవు.",
  },
  gu: {
    weeks: (n) => `${n} અઠવાડિયાં`,
    months: (n) => `${n} મહિના`,
    cases: (n) => `${n} પૂરા થયેલા કેસ`,
    court: (st, sp, c, k) => `${c} માં "${st}" પગથિયું સામાન્ય રીતે આશરે ${sp} ચાલ્યું છે, ${k} પરથી.`,
    all: (st, sp, k) => `જુદી જુદી કોર્ટમાં "${st}" પગથિયું સામાન્ય રીતે આશરે ${sp} ચાલ્યું છે, ${k} પરથી.`,
    notPromise: "આ બીજાને લાગેલો સમય છે; તમારા કેસ માટે કોઈ વચન નથી.",
    notEnough: "આ પગથિયું સામાન્ય રીતે કેટલો સમય લે છે તે કહી શકાય એટલા પૂરા થયેલા કેસ હજી નથી.",
  },
  kn: {
    weeks: (n) => `${n} ವಾರ`,
    months: (n) => `${n} ತಿಂಗಳು`,
    cases: (n) => `${n} ಮುಗಿದ ಕೇಸ್‌ಗಳ`,
    court: (st, sp, c, k) => `${c} ನಲ್ಲಿ "${st}" ಹಂತಕ್ಕೆ ಸಾಮಾನ್ಯವಾಗಿ ಸುಮಾರು ${sp} ಹಿಡಿದಿದೆ, ${k} ಆಧಾರದಲ್ಲಿ.`,
    all: (st, sp, k) => `ವಿವಿಧ ಕೋರ್ಟ್‌ಗಳಲ್ಲಿ "${st}" ಹಂತಕ್ಕೆ ಸಾಮಾನ್ಯವಾಗಿ ಸುಮಾರು ${sp} ಹಿಡಿದಿದೆ, ${k} ಆಧಾರದಲ್ಲಿ.`,
    notPromise: "ಇದು ಇತರರಿಗೆ ಹಿಡಿದ ಸಮಯ; ನಿಮ್ಮ ಕೇಸಿಗೆ ಭರವಸೆ ಅಲ್ಲ.",
    notEnough: "ಈ ಹಂತಕ್ಕೆ ಸಾಮಾನ್ಯವಾಗಿ ಎಷ್ಟು ಸಮಯ ಹಿಡಿಯುತ್ತದೆ ಎಂದು ಹೇಳಲು ಸಾಕಷ್ಟು ಮುಗಿದ ಕೇಸ್‌ಗಳು ಇನ್ನೂ ಇಲ್ಲ.",
  },
  ml: {
    weeks: (n) => `${n} ആഴ്ച`,
    months: (n) => `${n} മാസം`,
    cases: (n) => `${n} തീർപ്പായ കേസുകൾ`,
    court: (st, sp, c, k) => `${c} ൽ "${st}" ഘട്ടത്തിന് സാധാരണ ഏകദേശം ${sp} എടുത്തിട്ടുണ്ട്, ${k} അനുസരിച്ച്.`,
    all: (st, sp, k) => `വിവിധ കോടതികളിൽ "${st}" ഘട്ടത്തിന് സാധാരണ ഏകദേശം ${sp} എടുത്തിട്ടുണ്ട്, ${k} അനുസരിച്ച്.`,
    notPromise: "ഇത് മറ്റുള്ളവർക്ക് എടുത്ത സമയമാണ്; നിങ്ങളുടെ കേസിനുള്ള ഉറപ്പല്ല.",
    notEnough: "ഈ ഘട്ടത്തിന് സാധാരണ എത്ര സമയമെടുക്കുമെന്ന് പറയാൻ മതിയായ തീർപ്പായ കേസുകൾ ഇതുവരെയില്ല.",
  },
  pa: {
    weeks: (n) => `${n} ਹਫ਼ਤੇ`,
    months: (n) => `${n} ਮਹੀਨੇ`,
    cases: (n) => `${n} ਨਿਪਟੇ ਕੇਸਾਂ`,
    court: (st, sp, c, k) => `${c} ਵਿੱਚ "${st}" ਪੜਾਅ ਆਮ ਤੌਰ 'ਤੇ ਲਗਭਗ ${sp} ਚੱਲਿਆ ਹੈ, ${k} ਦੇ ਹਿਸਾਬ ਨਾਲ।`,
    all: (st, sp, k) => `ਵੱਖ-ਵੱਖ ਕੋਰਟਾਂ ਵਿੱਚ "${st}" ਪੜਾਅ ਆਮ ਤੌਰ 'ਤੇ ਲਗਭਗ ${sp} ਚੱਲਿਆ ਹੈ, ${k} ਦੇ ਹਿਸਾਬ ਨਾਲ।`,
    notPromise: "ਇਹ ਦੂਜਿਆਂ ਨੂੰ ਲੱਗਾ ਸਮਾਂ ਹੈ; ਤੁਹਾਡੇ ਕੇਸ ਲਈ ਕੋਈ ਵਾਅਦਾ ਨਹੀਂ।",
    notEnough: "ਇਹ ਪੜਾਅ ਆਮ ਤੌਰ 'ਤੇ ਕਿੰਨਾ ਸਮਾਂ ਲੈਂਦਾ ਹੈ, ਇਹ ਦੱਸਣ ਲਈ ਹਾਲੇ ਕਾਫ਼ੀ ਨਿਪਟੇ ਕੇਸ ਨਹੀਂ ਹਨ।",
  },
};
