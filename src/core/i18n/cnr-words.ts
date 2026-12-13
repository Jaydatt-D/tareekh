// When a CNR given (typed, or read off a paper) is another case in the court
// records: said plainly, and the person's own case is kept without it.

import type { Lang } from "@/core/domain/types";

type Words = {
  /** Add case: the CNR is another case. */
  otherCase: (cnr: string, title: string) => string;
  addWithout: string;
  fixCnr: string;
  /** Chat, from a paper: the CNR is another case, so theirs was kept as written. */
  paperOtherCase: (cnr: string, title: string) => string;
  /** Chat: "no" to the case a CNR they gave belongs to. */
  notThisOne: string;
};

export const CNR_WORDS: Record<Lang, Words> = {
  hi: {
    otherCase: (c, t) => `CNR ${c} कोर्ट के रिकॉर्ड में किसी और का केस है: ${t}। अपने काग़ज़ पर नंबर दोबारा देखिए।`,
    addWithout: "इस CNR के बिना मेरा केस जोड़ें",
    fixCnr: "CNR बदलें",
    paperOtherCase: (c, t) => `काग़ज़ पर लिखा CNR ${c} कोर्ट के रिकॉर्ड में किसी और का केस है (${t}), इसलिए उसे नहीं लिया।`,
    notThisOne: "ठीक है। हो सकता है नंबर का कोई अंक ग़लत हो, एक बार देख लीजिए। अगर आपका केस नया है और अभी ऑनलाइन नहीं है, तो दोनों पक्षों के नाम बताइए, मैं उसे आपके केस में जोड़ दूँगा।",
  },
  en: {
    otherCase: (c, t) => `CNR ${c} is another case in the court records: ${t}. Please check the number on your paper.`,
    addWithout: "Add my case without this CNR",
    fixCnr: "Change the CNR",
    paperOtherCase: (c, t) => `The CNR on the paper, ${c}, is another case in the court records (${t}), so I did not use it.`,
    notThisOne: "All right. A digit of the number may be wrong; please check it. If yours is a new case that is not online yet, tell me the names of both sides and I will add it to your cases.",
  },
  bn: {
    otherCase: (c, t) => `CNR ${c} আদালতের রেকর্ডে অন্য একটি মামলা: ${t}। আপনার কাগজে নম্বরটি আবার দেখুন।`,
    addWithout: "এই CNR ছাড়া আমার মামলা যোগ করুন",
    fixCnr: "CNR বদলান",
    paperOtherCase: (c, t) => `কাগজের CNR ${c} আদালতের রেকর্ডে অন্য একটি মামলা (${t}), তাই সেটি নিইনি।`,
    notThisOne: "ঠিক আছে। নম্বরের কোনো অঙ্ক ভুল হতে পারে, একবার দেখে নিন। আপনার মামলা নতুন হলে এবং এখনও অনলাইনে না থাকলে, দুই পক্ষের নাম বলুন, আমি সেটি আপনার মামলায় যোগ করব।",
  },
  ta: {
    otherCase: (c, t) => `CNR ${c} நீதிமன்றப் பதிவுகளில் வேறொரு வழக்கு: ${t}. உங்கள் காகிதத்தில் உள்ள எண்ணை மீண்டும் பாருங்கள்.`,
    addWithout: "இந்த CNR இல்லாமல் என் வழக்கைச் சேர்",
    fixCnr: "CNR-ஐ மாற்று",
    paperOtherCase: (c, t) => `காகிதத்தில் உள்ள CNR ${c} நீதிமன்றப் பதிவுகளில் வேறொரு வழக்கு (${t}), அதனால் அதைப் பயன்படுத்தவில்லை.`,
    notThisOne: "சரி. எண்ணில் ஒரு இலக்கம் தவறாக இருக்கலாம், ஒருமுறை சரிபாருங்கள். உங்கள் வழக்கு புதியது, இன்னும் ஆன்லைனில் இல்லை என்றால், இரு தரப்பினரின் பெயர்களைச் சொல்லுங்கள், அதை உங்கள் வழக்குகளில் சேர்க்கிறேன்.",
  },
  mr: {
    otherCase: (c, t) => `CNR ${c} कोर्टाच्या नोंदीत दुसऱ्याची केस आहे: ${t}. तुमच्या कागदावरचा नंबर पुन्हा पाहा.`,
    addWithout: "हा CNR न घेता माझी केस जोडा",
    fixCnr: "CNR बदला",
    paperOtherCase: (c, t) => `कागदावरचा CNR ${c} कोर्टाच्या नोंदीत दुसऱ्याची केस आहे (${t}), म्हणून तो घेतला नाही.`,
    notThisOne: "ठीक आहे. नंबरचा एखादा अंक चुकीचा असू शकतो, एकदा तपासा. तुमची केस नवीन असेल आणि अजून ऑनलाइन नसेल, तर दोन्ही पक्षांची नावे सांगा, मी ती तुमच्या केसेसमध्ये जोडेन.",
  },
  te: {
    otherCase: (c, t) => `CNR ${c} కోర్టు రికార్డుల్లో వేరే కేసు: ${t}. మీ కాగితంపై ఉన్న నంబర్‌ను మళ్ళీ చూడండి.`,
    addWithout: "ఈ CNR లేకుండా నా కేసు చేర్చండి",
    fixCnr: "CNR మార్చండి",
    paperOtherCase: (c, t) => `కాగితంపై ఉన్న CNR ${c} కోర్టు రికార్డుల్లో వేరే కేసు (${t}), అందుకే దాన్ని తీసుకోలేదు.`,
    notThisOne: "సరే. నంబర్‌లో ఒక అంకె తప్పు కావచ్చు, ఒకసారి చూడండి. మీ కేసు కొత్తది, ఇంకా ఆన్‌లైన్‌లో లేకపోతే, రెండు పక్షాల పేర్లు చెప్పండి, దాన్ని మీ కేసుల్లో చేర్చుతాను.",
  },
  gu: {
    otherCase: (c, t) => `CNR ${c} કોર્ટના રેકોર્ડમાં બીજાનો કેસ છે: ${t}. તમારા કાગળ પરનો નંબર ફરી જુઓ.`,
    addWithout: "આ CNR વગર મારો કેસ ઉમેરો",
    fixCnr: "CNR બદલો",
    paperOtherCase: (c, t) => `કાગળ પરનો CNR ${c} કોર્ટના રેકોર્ડમાં બીજાનો કેસ છે (${t}), તેથી તે લીધો નથી.`,
    notThisOne: "ઠીક છે. નંબરનો કોઈ અંક ખોટો હોઈ શકે, એક વાર તપાસી લો. જો તમારો કેસ નવો હોય અને હજુ ઓનલાઇન ન હોય, તો બંને પક્ષોનાં નામ કહો, હું તેને તમારા કેસમાં ઉમેરીશ.",
  },
  kn: {
    otherCase: (c, t) => `CNR ${c} ನ್ಯಾಯಾಲಯದ ದಾಖಲೆಗಳಲ್ಲಿ ಬೇರೆ ಕೇಸ್: ${t}. ನಿಮ್ಮ ಕಾಗದದಲ್ಲಿರುವ ಸಂಖ್ಯೆಯನ್ನು ಮತ್ತೆ ನೋಡಿ.`,
    addWithout: "ಈ CNR ಇಲ್ಲದೆ ನನ್ನ ಕೇಸ್ ಸೇರಿಸಿ",
    fixCnr: "CNR ಬದಲಿಸಿ",
    paperOtherCase: (c, t) => `ಕಾಗದದಲ್ಲಿರುವ CNR ${c} ನ್ಯಾಯಾಲಯದ ದಾಖಲೆಗಳಲ್ಲಿ ಬೇರೆ ಕೇಸ್ (${t}), ಆದ್ದರಿಂದ ಅದನ್ನು ತೆಗೆದುಕೊಳ್ಳಲಿಲ್ಲ.`,
    notThisOne: "ಸರಿ. ಸಂಖ್ಯೆಯ ಒಂದು ಅಂಕೆ ತಪ್ಪಿರಬಹುದು, ಒಮ್ಮೆ ನೋಡಿ. ನಿಮ್ಮ ಕೇಸ್ ಹೊಸದಾಗಿದ್ದು ಇನ್ನೂ ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ ಇಲ್ಲದಿದ್ದರೆ, ಎರಡೂ ಕಡೆಯವರ ಹೆಸರು ಹೇಳಿ, ಅದನ್ನು ನಿಮ್ಮ ಕೇಸ್‌ಗಳಿಗೆ ಸೇರಿಸುತ್ತೇನೆ.",
  },
  ml: {
    otherCase: (c, t) => `CNR ${c} കോടതി രേഖകളിൽ മറ്റൊരു കേസാണ്: ${t}. നിങ്ങളുടെ കടലാസിലെ നമ്പർ വീണ്ടും നോക്കൂ.`,
    addWithout: "ഈ CNR ഇല്ലാതെ എന്റെ കേസ് ചേർക്കുക",
    fixCnr: "CNR മാറ്റുക",
    paperOtherCase: (c, t) => `കടലാസിലെ CNR ${c} കോടതി രേഖകളിൽ മറ്റൊരു കേസാണ് (${t}), അതിനാൽ അത് എടുത്തില്ല.`,
    notThisOne: "ശരി. നമ്പറിലെ ഒരു അക്കം തെറ്റായിരിക്കാം, ഒന്ന് നോക്കൂ. നിങ്ങളുടെ കേസ് പുതിയതാണെങ്കിൽ, ഇതുവരെ ഓൺലൈനിൽ ഇല്ലെങ്കിൽ, രണ്ടു കക്ഷികളുടെയും പേരുകൾ പറയൂ, ഞാൻ അത് നിങ്ങളുടെ കേസുകളിൽ ചേർക്കാം.",
  },
  pa: {
    otherCase: (c, t) => `CNR ${c} ਅਦਾਲਤ ਦੇ ਰਿਕਾਰਡ ਵਿੱਚ ਕਿਸੇ ਹੋਰ ਦਾ ਕੇਸ ਹੈ: ${t}। ਆਪਣੇ ਕਾਗ਼ਜ਼ ਉੱਤੇ ਨੰਬਰ ਦੁਬਾਰਾ ਦੇਖੋ।`,
    addWithout: "ਇਸ CNR ਤੋਂ ਬਿਨਾਂ ਮੇਰਾ ਕੇਸ ਜੋੜੋ",
    fixCnr: "CNR ਬਦਲੋ",
    paperOtherCase: (c, t) => `ਕਾਗ਼ਜ਼ ਉੱਤੇ ਲਿਖਿਆ CNR ${c} ਅਦਾਲਤ ਦੇ ਰਿਕਾਰਡ ਵਿੱਚ ਕਿਸੇ ਹੋਰ ਦਾ ਕੇਸ ਹੈ (${t}), ਇਸ ਲਈ ਉਹ ਨਹੀਂ ਲਿਆ।`,
    notThisOne: "ਠੀਕ ਹੈ। ਹੋ ਸਕਦਾ ਹੈ ਨੰਬਰ ਦਾ ਕੋਈ ਅੰਕ ਗ਼ਲਤ ਹੋਵੇ, ਇੱਕ ਵਾਰ ਦੇਖ ਲਓ। ਜੇ ਤੁਹਾਡਾ ਕੇਸ ਨਵਾਂ ਹੈ ਅਤੇ ਹਾਲੇ ਆਨਲਾਈਨ ਨਹੀਂ, ਤਾਂ ਦੋਵਾਂ ਧਿਰਾਂ ਦੇ ਨਾਮ ਦੱਸੋ, ਮੈਂ ਉਸਨੂੰ ਤੁਹਾਡੇ ਕੇਸਾਂ ਵਿੱਚ ਜੋੜ ਦਿਆਂਗਾ।",
  },
};
