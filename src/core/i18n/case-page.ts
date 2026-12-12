// The laptop case page's own words (the Docket's DL04), in every language:
// the panel titles beside the case file, and the few buttons it adds.

import type { Lang } from "@/core/domain/types";

export type CasePageWords = {
  whatMeans: string;
  /** s: the name of the step the case is at. */
  atStage: (s: string) => string;
  story: string;
  fullTimeline: string;
  differentStep: string;
  addCalendar: string;
  papers: string;
  orderOf: (d: string) => string;
  finalOrder: (d: string) => string;
  running: string;
  against: (a: string, b: string) => string;
  whereFrom: string;
  linkCopied: string;
  reminders: string;
  /** The calendar event's title. */
  hearingFor: (title: string) => string;
};

export const CASE_PAGE: Record<Lang, CasePageWords> = {
  en: {
    whatMeans: "What this means",
    atStage: (s) => `Where your case is now: ${s}`,
    story: "The story so far",
    fullTimeline: "Full timeline",
    differentStep: "My case is at a different step",
    addCalendar: "Add to calendar",
    papers: "Papers",
    orderOf: (d) => `Order of ${d}`,
    finalOrder: (d) => `Final order, ${d}`,
    running: "Running",
    against: (a, b) => `${a} against ${b}`,
    whereFrom: "Where this comes from",
    linkCopied: "Link copied",
    reminders: "Reminders",
    hearingFor: (t) => `Court date: ${t}`,
  },
  hi: {
    whatMeans: "इसका मतलब क्या है",
    atStage: (s) => `आपका केस अभी यहाँ है: ${s}`,
    story: "अब तक की कहानी",
    fullTimeline: "पूरी टाइमलाइन",
    differentStep: "मेरा केस किसी और चरण पर है",
    addCalendar: "कैलेंडर में जोड़ें",
    papers: "कागज़ात",
    orderOf: (d) => `${d} का आदेश`,
    finalOrder: (d) => `अंतिम आदेश, ${d}`,
    running: "चल रहा",
    against: (a, b) => `${a} बनाम ${b}`,
    whereFrom: "यह जानकारी कहाँ से है",
    linkCopied: "लिंक कॉपी हो गया",
    reminders: "रिमाइंडर",
    hearingFor: (t) => `कोर्ट की तारीख़: ${t}`,
  },
  mr: {
    whatMeans: "याचा अर्थ काय",
    atStage: (s) => `तुमची केस आता इथे आहे: ${s}`,
    story: "आतापर्यंतची कहाणी",
    fullTimeline: "पूर्ण टाइमलाइन",
    differentStep: "माझी केस वेगळ्या टप्प्यावर आहे",
    addCalendar: "कॅलेंडरमध्ये जोडा",
    papers: "कागदपत्रे",
    orderOf: (d) => `${d} चा आदेश`,
    finalOrder: (d) => `अंतिम आदेश, ${d}`,
    running: "चालू",
    against: (a, b) => `${a} विरुद्ध ${b}`,
    whereFrom: "ही माहिती कुठून आली",
    linkCopied: "लिंक कॉपी झाली",
    reminders: "स्मरणपत्रे",
    hearingFor: (t) => `कोर्टाची तारीख: ${t}`,
  },
  bn: {
    whatMeans: "এর মানে কী",
    atStage: (s) => `আপনার মামলা এখন এখানে: ${s}`,
    story: "এখন পর্যন্ত যা হয়েছে",
    fullTimeline: "পুরো টাইমলাইন",
    differentStep: "আমার মামলা অন্য ধাপে আছে",
    addCalendar: "ক্যালেন্ডারে যোগ করুন",
    papers: "কাগজপত্র",
    orderOf: (d) => `${d}-এর আদেশ`,
    finalOrder: (d) => `চূড়ান্ত আদেশ, ${d}`,
    running: "চলছে",
    against: (a, b) => `${a} বনাম ${b}`,
    whereFrom: "এই তথ্য কোথা থেকে",
    linkCopied: "লিংক কপি হয়েছে",
    reminders: "রিমাইন্ডার",
    hearingFor: (t) => `আদালতের তারিখ: ${t}`,
  },
  ta: {
    whatMeans: "இதன் பொருள் என்ன",
    atStage: (s) => `உங்கள் வழக்கு இப்போது இங்கே உள்ளது: ${s}`,
    story: "இதுவரை நடந்தது",
    fullTimeline: "முழு காலவரிசை",
    differentStep: "என் வழக்கு வேறு கட்டத்தில் உள்ளது",
    addCalendar: "நாட்காட்டியில் சேர்",
    papers: "ஆவணங்கள்",
    orderOf: (d) => `${d} உத்தரவு`,
    finalOrder: (d) => `இறுதி உத்தரவு, ${d}`,
    running: "நடந்து வருகிறது",
    against: (a, b) => `${a} எதிர் ${b}`,
    whereFrom: "இந்தத் தகவல் எங்கிருந்து",
    linkCopied: "இணைப்பு நகலெடுக்கப்பட்டது",
    reminders: "நினைவூட்டல்கள்",
    hearingFor: (t) => `நீதிமன்ற தேதி: ${t}`,
  },
  te: {
    whatMeans: "దీని అర్థం ఏమిటి",
    atStage: (s) => `మీ కేసు ఇప్పుడు ఇక్కడ ఉంది: ${s}`,
    story: "ఇప్పటివరకు జరిగింది",
    fullTimeline: "పూర్తి టైమ్‌లైన్",
    differentStep: "నా కేసు వేరే దశలో ఉంది",
    addCalendar: "క్యాలెండర్‌లో చేర్చండి",
    papers: "పత్రాలు",
    orderOf: (d) => `${d} నాటి ఉత్తర్వు`,
    finalOrder: (d) => `తుది ఉత్తర్వు, ${d}`,
    running: "నడుస్తోంది",
    against: (a, b) => `${a} వర్సెస్ ${b}`,
    whereFrom: "ఈ సమాచారం ఎక్కడి నుంచి",
    linkCopied: "లింక్ కాపీ అయింది",
    reminders: "రిమైండర్లు",
    hearingFor: (t) => `కోర్టు తేదీ: ${t}`,
  },
  gu: {
    whatMeans: "આનો અર્થ શું",
    atStage: (s) => `તમારો કેસ હવે અહીં છે: ${s}`,
    story: "અત્યાર સુધી શું થયું",
    fullTimeline: "આખી ટાઇમલાઇન",
    differentStep: "મારો કેસ બીજા તબક્કે છે",
    addCalendar: "કૅલેન્ડરમાં ઉમેરો",
    papers: "કાગળો",
    orderOf: (d) => `${d} નો હુકમ`,
    finalOrder: (d) => `અંતિમ હુકમ, ${d}`,
    running: "ચાલુ",
    against: (a, b) => `${a} વિરુદ્ધ ${b}`,
    whereFrom: "આ માહિતી ક્યાંથી",
    linkCopied: "લિંક કૉપી થઈ",
    reminders: "રિમાઇન્ડર",
    hearingFor: (t) => `કોર્ટની તારીખ: ${t}`,
  },
  kn: {
    whatMeans: "ಇದರ ಅರ್ಥ ಏನು",
    atStage: (s) => `ನಿಮ್ಮ ಪ್ರಕರಣ ಈಗ ಇಲ್ಲಿದೆ: ${s}`,
    story: "ಇಲ್ಲಿಯವರೆಗೆ ನಡೆದದ್ದು",
    fullTimeline: "ಪೂರ್ಣ ಟೈಮ್‌ಲೈನ್",
    differentStep: "ನನ್ನ ಪ್ರಕರಣ ಬೇರೆ ಹಂತದಲ್ಲಿದೆ",
    addCalendar: "ಕ್ಯಾಲೆಂಡರ್‌ಗೆ ಸೇರಿಸಿ",
    papers: "ದಾಖಲೆಗಳು",
    orderOf: (d) => `${d} ರ ಆದೇಶ`,
    finalOrder: (d) => `ಅಂತಿಮ ಆದೇಶ, ${d}`,
    running: "ನಡೆಯುತ್ತಿದೆ",
    against: (a, b) => `${a} ವಿರುದ್ಧ ${b}`,
    whereFrom: "ಈ ಮಾಹಿತಿ ಎಲ್ಲಿಂದ",
    linkCopied: "ಲಿಂಕ್ ನಕಲಾಯಿತು",
    reminders: "ಜ್ಞಾಪನೆಗಳು",
    hearingFor: (t) => `ನ್ಯಾಯಾಲಯದ ದಿನಾಂಕ: ${t}`,
  },
  ml: {
    whatMeans: "ഇതിന്റെ അർത്ഥം",
    atStage: (s) => `നിങ്ങളുടെ കേസ് ഇപ്പോൾ ഇവിടെയാണ്: ${s}`,
    story: "ഇതുവരെ നടന്നത്",
    fullTimeline: "മുഴുവൻ ടൈംലൈൻ",
    differentStep: "എന്റെ കേസ് മറ്റൊരു ഘട്ടത്തിലാണ്",
    addCalendar: "കലണ്ടറിൽ ചേർക്കുക",
    papers: "രേഖകൾ",
    orderOf: (d) => `${d} ലെ ഉത്തരവ്`,
    finalOrder: (d) => `അന്തിമ ഉത്തരവ്, ${d}`,
    running: "നടക്കുന്നു",
    against: (a, b) => `${a} v. ${b}`,
    whereFrom: "ഈ വിവരം എവിടെ നിന്ന്",
    linkCopied: "ലിങ്ക് പകർത്തി",
    reminders: "ഓർമ്മപ്പെടുത്തലുകൾ",
    hearingFor: (t) => `കോടതി തീയതി: ${t}`,
  },
  pa: {
    whatMeans: "ਇਸਦਾ ਮਤਲਬ ਕੀ ਹੈ",
    atStage: (s) => `ਤੁਹਾਡਾ ਕੇਸ ਹੁਣ ਇੱਥੇ ਹੈ: ${s}`,
    story: "ਹੁਣ ਤੱਕ ਕੀ ਹੋਇਆ",
    fullTimeline: "ਪੂਰੀ ਟਾਈਮਲਾਈਨ",
    differentStep: "ਮੇਰਾ ਕੇਸ ਕਿਸੇ ਹੋਰ ਪੜਾਅ 'ਤੇ ਹੈ",
    addCalendar: "ਕੈਲੰਡਰ ਵਿੱਚ ਜੋੜੋ",
    papers: "ਕਾਗਜ਼ਾਤ",
    orderOf: (d) => `${d} ਦਾ ਹੁਕਮ`,
    finalOrder: (d) => `ਅੰਤਿਮ ਹੁਕਮ, ${d}`,
    running: "ਚੱਲ ਰਿਹਾ",
    against: (a, b) => `${a} ਬਨਾਮ ${b}`,
    whereFrom: "ਇਹ ਜਾਣਕਾਰੀ ਕਿੱਥੋਂ",
    linkCopied: "ਲਿੰਕ ਕਾਪੀ ਹੋ ਗਿਆ",
    reminders: "ਰੀਮਾਈਂਡਰ",
    hearingFor: (t) => `ਅਦਾਲਤ ਦੀ ਤਾਰੀਖ: ${t}`,
  },
};

/** An all-day calendar event for a court date, as an .ics file's text. */
export function hearingIcs(opts: { cnr: string; date: string; title: string; description: string; location: string; now?: Date }): string {
  const day = opts.date.replaceAll("-", "");
  const next = new Date(`${opts.date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const end = next.toISOString().slice(0, 10).replaceAll("-", "");
  const stamp = (opts.now ?? new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tareekh//Court date//EN",
    "BEGIN:VEVENT",
    `UID:${opts.cnr}-${day}@tareekh`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${esc(opts.title)}`,
    `DESCRIPTION:${esc(opts.description)}`,
    `LOCATION:${esc(opts.location)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

// My cases (the Docket's DL05): the numbers above the cards, and the lawyer's update beside them.
export type CasesPageWords = {
  counts: (active: number, closed: number) => string;
  saved: string;
  hearingsSoFar: string;
  inActive: string;
  activeCases: string;
  closedN: (n: number) => string;
  waitingForYou: string;
  lawyerUpdates: string;
  nothingWaiting: string;
  updateFromLawyer: string;
  seeIt: string;
  untilAccept: string;
  noDate: string;
};

export const CASES_PAGE: Record<Lang, CasesPageWords> = {
  en: {
    counts: (a, c) => `${a} active · ${c} closed`,
    saved: "Saved on this device and in your case file. Open a case to see the latest from the court.",
    hearingsSoFar: "Hearings so far",
    inActive: "Across your active cases",
    activeCases: "Active cases",
    closedN: (n) => `${n} closed`,
    waitingForYou: "Waiting for you",
    lawyerUpdates: "Updates from your lawyer",
    nothingWaiting: "Nothing to answer",
    updateFromLawyer: "Update from your lawyer",
    seeIt: "See the update",
    untilAccept: "Nothing changes on your case until you accept.",
    noDate: "No date yet",
  },
  hi: {
    counts: (a, c) => `${a} चालू · ${c} बंद`,
    saved: "इस फ़ोन पर और आपकी केस फ़ाइल में सहेजे गए। कोर्ट की नई जानकारी के लिए केस खोलें।",
    hearingsSoFar: "अब तक की सुनवाइयाँ",
    inActive: "आपके चालू केसों में",
    activeCases: "चालू केस",
    closedN: (n) => `${n} बंद`,
    waitingForYou: "आपका इंतज़ार",
    lawyerUpdates: "आपके वकील के अपडेट",
    nothingWaiting: "कुछ जवाब देना बाकी नहीं",
    updateFromLawyer: "आपके वकील का अपडेट",
    seeIt: "अपडेट देखें",
    untilAccept: "आपकी मंज़ूरी तक आपके केस में कुछ नहीं बदलता।",
    noDate: "अभी कोई तारीख़ नहीं",
  },
  mr: {
    counts: (a, c) => `${a} चालू · ${c} बंद`,
    saved: "या फोनवर आणि तुमच्या केस फाइलमध्ये जतन. कोर्टाची नवी माहिती पाहण्यासाठी केस उघडा.",
    hearingsSoFar: "आतापर्यंतच्या सुनावण्या",
    inActive: "तुमच्या चालू केसेसमध्ये",
    activeCases: "चालू केसेस",
    closedN: (n) => `${n} बंद`,
    waitingForYou: "तुमची वाट पाहत आहे",
    lawyerUpdates: "तुमच्या वकिलांचे अपडेट",
    nothingWaiting: "उत्तर द्यायचे काही नाही",
    updateFromLawyer: "तुमच्या वकिलांचा अपडेट",
    seeIt: "अपडेट पाहा",
    untilAccept: "तुम्ही स्वीकारेपर्यंत तुमच्या केसमध्ये काहीही बदलत नाही.",
    noDate: "अजून तारीख नाही",
  },
  bn: {
    counts: (a, c) => `${a}টি চলছে · ${c}টি বন্ধ`,
    saved: "এই ফোনে এবং আপনার মামলার ফাইলে রাখা আছে। আদালতের নতুন খবর দেখতে মামলা খুলুন।",
    hearingsSoFar: "এখন পর্যন্ত শুনানি",
    inActive: "আপনার চলমান মামলাগুলিতে",
    activeCases: "চলমান মামলা",
    closedN: (n) => `${n}টি বন্ধ`,
    waitingForYou: "আপনার অপেক্ষায়",
    lawyerUpdates: "আপনার উকিলের আপডেট",
    nothingWaiting: "উত্তর দেওয়ার কিছু নেই",
    updateFromLawyer: "আপনার উকিলের আপডেট",
    seeIt: "আপডেট দেখুন",
    untilAccept: "আপনি মেনে না নেওয়া পর্যন্ত আপনার মামলায় কিছু বদলায় না।",
    noDate: "এখনও তারিখ নেই",
  },
  ta: {
    counts: (a, c) => `${a} நடப்பில் · ${c} முடிந்தவை`,
    saved: "இந்த போனிலும் உங்கள் வழக்குக் கோப்பிலும் சேமிக்கப்பட்டது. நீதிமன்றத்தின் புதிய தகவலுக்கு வழக்கைத் திறக்கவும்.",
    hearingsSoFar: "இதுவரை நடந்த விசாரணைகள்",
    inActive: "உங்கள் நடப்பு வழக்குகளில்",
    activeCases: "நடப்பு வழக்குகள்",
    closedN: (n) => `${n} முடிந்தவை`,
    waitingForYou: "உங்களுக்காகக் காத்திருக்கிறது",
    lawyerUpdates: "உங்கள் வழக்கறிஞரின் புதுப்பிப்புகள்",
    nothingWaiting: "பதில் சொல்ல எதுவும் இல்லை",
    updateFromLawyer: "உங்கள் வழக்கறிஞரின் புதுப்பிப்பு",
    seeIt: "புதுப்பிப்பைப் பார்",
    untilAccept: "நீங்கள் ஏற்கும் வரை உங்கள் வழக்கில் எதுவும் மாறாது.",
    noDate: "இன்னும் தேதி இல்லை",
  },
  te: {
    counts: (a, c) => `${a} నడుస్తున్నవి · ${c} ముగిసినవి`,
    saved: "ఈ ఫోన్‌లో మరియు మీ కేసు ఫైల్‌లో భద్రపరిచాం. కోర్టు తాజా సమాచారం కోసం కేసును తెరవండి.",
    hearingsSoFar: "ఇప్పటివరకు విచారణలు",
    inActive: "మీ నడుస్తున్న కేసుల్లో",
    activeCases: "నడుస్తున్న కేసులు",
    closedN: (n) => `${n} ముగిసినవి`,
    waitingForYou: "మీ కోసం వేచి ఉంది",
    lawyerUpdates: "మీ లాయర్ అప్‌డేట్‌లు",
    nothingWaiting: "జవాబు ఇవ్వాల్సింది ఏమీ లేదు",
    updateFromLawyer: "మీ లాయర్ నుంచి అప్‌డేట్",
    seeIt: "అప్‌డేట్ చూడండి",
    untilAccept: "మీరు ఒప్పుకునే వరకు మీ కేసులో ఏమీ మారదు.",
    noDate: "ఇంకా తేదీ లేదు",
  },
  gu: {
    counts: (a, c) => `${a} ચાલુ · ${c} બંધ`,
    saved: "આ ફોન પર અને તમારી કેસ ફાઇલમાં સાચવેલું. કોર્ટની નવી માહિતી માટે કેસ ખોલો.",
    hearingsSoFar: "અત્યાર સુધીની સુનાવણી",
    inActive: "તમારા ચાલુ કેસોમાં",
    activeCases: "ચાલુ કેસ",
    closedN: (n) => `${n} બંધ`,
    waitingForYou: "તમારી રાહ જુએ છે",
    lawyerUpdates: "તમારા વકીલના અપડેટ",
    nothingWaiting: "જવાબ આપવાનું કંઈ નથી",
    updateFromLawyer: "તમારા વકીલનો અપડેટ",
    seeIt: "અપડેટ જુઓ",
    untilAccept: "તમે સ્વીકારો નહીં ત્યાં સુધી તમારા કેસમાં કંઈ બદલાતું નથી.",
    noDate: "હજી તારીખ નથી",
  },
  kn: {
    counts: (a, c) => `${a} ನಡೆಯುತ್ತಿವೆ · ${c} ಮುಗಿದಿವೆ`,
    saved: "ಈ ಫೋನ್‌ನಲ್ಲಿ ಮತ್ತು ನಿಮ್ಮ ಪ್ರಕರಣದ ಫೈಲ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ. ನ್ಯಾಯಾಲಯದ ಹೊಸ ಮಾಹಿತಿಗೆ ಪ್ರಕರಣ ತೆರೆಯಿರಿ.",
    hearingsSoFar: "ಇಲ್ಲಿಯವರೆಗಿನ ವಿಚಾರಣೆಗಳು",
    inActive: "ನಿಮ್ಮ ನಡೆಯುತ್ತಿರುವ ಪ್ರಕರಣಗಳಲ್ಲಿ",
    activeCases: "ನಡೆಯುತ್ತಿರುವ ಪ್ರಕರಣಗಳು",
    closedN: (n) => `${n} ಮುಗಿದಿವೆ`,
    waitingForYou: "ನಿಮಗಾಗಿ ಕಾಯುತ್ತಿದೆ",
    lawyerUpdates: "ನಿಮ್ಮ ವಕೀಲರ ಅಪ್‌ಡೇಟ್‌ಗಳು",
    nothingWaiting: "ಉತ್ತರಿಸಲು ಏನೂ ಇಲ್ಲ",
    updateFromLawyer: "ನಿಮ್ಮ ವಕೀಲರಿಂದ ಅಪ್‌ಡೇಟ್",
    seeIt: "ಅಪ್‌ಡೇಟ್ ನೋಡಿ",
    untilAccept: "ನೀವು ಒಪ್ಪುವವರೆಗೆ ನಿಮ್ಮ ಪ್ರಕರಣದಲ್ಲಿ ಏನೂ ಬದಲಾಗುವುದಿಲ್ಲ.",
    noDate: "ಇನ್ನೂ ದಿನಾಂಕ ಇಲ್ಲ",
  },
  ml: {
    counts: (a, c) => `${a} നടക്കുന്നവ · ${c} തീർന്നവ`,
    saved: "ഈ ഫോണിലും നിങ്ങളുടെ കേസ് ഫയലിലും സൂക്ഷിച്ചു. കോടതിയിലെ പുതിയ വിവരത്തിന് കേസ് തുറക്കുക.",
    hearingsSoFar: "ഇതുവരെയുള്ള വാദം കേൾക്കലുകൾ",
    inActive: "നിങ്ങളുടെ നടക്കുന്ന കേസുകളിൽ",
    activeCases: "നടക്കുന്ന കേസുകൾ",
    closedN: (n) => `${n} തീർന്നവ`,
    waitingForYou: "നിങ്ങളെ കാത്തിരിക്കുന്നു",
    lawyerUpdates: "നിങ്ങളുടെ വക്കീലിന്റെ അപ്ഡേറ്റുകൾ",
    nothingWaiting: "മറുപടി നൽകാൻ ഒന്നുമില്ല",
    updateFromLawyer: "നിങ്ങളുടെ വക്കീലിന്റെ അപ്ഡേറ്റ്",
    seeIt: "അപ്ഡേറ്റ് കാണുക",
    untilAccept: "നിങ്ങൾ സ്വീകരിക്കുന്നതുവരെ നിങ്ങളുടെ കേസിൽ ഒന്നും മാറില്ല.",
    noDate: "ഇതുവരെ തീയതിയില്ല",
  },
  pa: {
    counts: (a, c) => `${a} ਚੱਲ ਰਹੇ · ${c} ਬੰਦ`,
    saved: "ਇਸ ਫ਼ੋਨ 'ਤੇ ਅਤੇ ਤੁਹਾਡੀ ਕੇਸ ਫ਼ਾਈਲ ਵਿੱਚ ਸੰਭਾਲੇ ਗਏ। ਅਦਾਲਤ ਦੀ ਨਵੀਂ ਜਾਣਕਾਰੀ ਲਈ ਕੇਸ ਖੋਲ੍ਹੋ।",
    hearingsSoFar: "ਹੁਣ ਤੱਕ ਦੀਆਂ ਸੁਣਵਾਈਆਂ",
    inActive: "ਤੁਹਾਡੇ ਚੱਲ ਰਹੇ ਕੇਸਾਂ ਵਿੱਚ",
    activeCases: "ਚੱਲ ਰਹੇ ਕੇਸ",
    closedN: (n) => `${n} ਬੰਦ`,
    waitingForYou: "ਤੁਹਾਡੀ ਉਡੀਕ ਵਿੱਚ",
    lawyerUpdates: "ਤੁਹਾਡੇ ਵਕੀਲ ਦੇ ਅੱਪਡੇਟ",
    nothingWaiting: "ਜਵਾਬ ਦੇਣ ਲਈ ਕੁਝ ਨਹੀਂ",
    updateFromLawyer: "ਤੁਹਾਡੇ ਵਕੀਲ ਦਾ ਅੱਪਡੇਟ",
    seeIt: "ਅੱਪਡੇਟ ਵੇਖੋ",
    untilAccept: "ਜਦ ਤੱਕ ਤੁਸੀਂ ਮਨਜ਼ੂਰ ਨਹੀਂ ਕਰਦੇ, ਤੁਹਾਡੇ ਕੇਸ ਵਿੱਚ ਕੁਝ ਨਹੀਂ ਬਦਲਦਾ।",
    noDate: "ਹਾਲੇ ਕੋਈ ਤਾਰੀਖ ਨਹੀਂ",
  },
};

/** Words for "Add my case" (laptop DL06): the photo drop, the preview's
 *  label, the privacy card and the CNR tip. */
export type AddCaseWords = {
  drop: string;
  choose: string;
  howLook: string;
  onlyYou: string;
  whereCnr: string;
  whereCnrText: string;
  hint: string;
};

export const ADD_CASE: Record<Lang, AddCaseWords> = {
  en: {
    drop: "Drop a notice, summons or order here. Tareekh reads it, and you check every field before adding.",
    choose: "Choose photo",
    howLook: "How it will look",
    onlyYou: "Only you can see it",
    whereCnr: "Where is the CNR?",
    whereCnrText: "It's the 16-character number at the top of a court order or summons, like MHPU010012342023.",
    hint: "Give the CNR, or the names of both sides",
  },
  hi: {
    drop: "नोटिस, समन या आदेश यहाँ डालें। तारीख़ उसे पढ़ेगा, और जोड़ने से पहले आप हर बात जाँच लें।",
    choose: "फ़ोटो चुनें",
    howLook: "यह ऐसा दिखेगा",
    onlyYou: "इसे सिर्फ़ आप देख सकते हैं",
    whereCnr: "CNR कहाँ मिलेगा?",
    whereCnrText: "यह अदालत के आदेश या समन में सबसे ऊपर लिखा 16 अक्षरों का नंबर है, जैसे MHPU010012342023।",
    hint: "CNR दें, या दोनों पक्षों के नाम",
  },
  bn: {
    drop: "নোটিস, সমন বা আদেশ এখানে দিন। তারিখ সেটি পড়বে, আর যোগ করার আগে আপনি প্রতিটি ঘর মিলিয়ে নেবেন।",
    choose: "ছবি বাছুন",
    howLook: "এটি এমন দেখাবে",
    onlyYou: "শুধু আপনি এটি দেখতে পাবেন",
    whereCnr: "CNR কোথায় পাব?",
    whereCnrText: "আদালতের আদেশ বা সমনের একেবারে উপরে লেখা ১৬ অক্ষরের নম্বর, যেমন MHPU010012342023।",
    hint: "CNR দিন, বা দুই পক্ষের নাম",
  },
  ta: {
    drop: "நோட்டீஸ், சம்மன் அல்லது உத்தரவை இங்கே இடுங்கள். தாரீக் அதைப் படிக்கும்; சேர்க்கும் முன் ஒவ்வொரு விவரத்தையும் நீங்கள் சரிபார்க்கலாம்.",
    choose: "படத்தைத் தேர்வுசெய்க",
    howLook: "இது இப்படித் தெரியும்",
    onlyYou: "இதை நீங்கள் மட்டுமே பார்க்க முடியும்",
    whereCnr: "CNR எங்கே இருக்கும்?",
    whereCnrText: "நீதிமன்ற உத்தரவு அல்லது சம்மனின் மேலே உள்ள 16 எழுத்து எண், உதாரணம் MHPU010012342023.",
    hint: "CNR அல்லது இரு தரப்பின் பெயர்களைக் கொடுங்கள்",
  },
  mr: {
    drop: "नोटीस, समन्स किंवा आदेश इथे टाका. तारीख तो वाचेल, आणि जोडण्यापूर्वी तुम्ही प्रत्येक माहिती तपासा.",
    choose: "फोटो निवडा",
    howLook: "हे असे दिसेल",
    onlyYou: "हे फक्त तुम्हालाच दिसेल",
    whereCnr: "CNR कुठे असतो?",
    whereCnrText: "न्यायालयाच्या आदेशावर किंवा समन्सवर सर्वात वर असलेला 16 अक्षरी क्रमांक, उदा. MHPU010012342023.",
    hint: "CNR द्या, किंवा दोन्ही पक्षांची नावे",
  },
  te: {
    drop: "నోటీసు, సమన్లు లేదా ఆదేశాన్ని ఇక్కడ వేయండి. తారీఖ్ దాన్ని చదువుతుంది; చేర్చే ముందు మీరు ప్రతి వివరాన్ని సరిచూసుకోండి.",
    choose: "ఫోటో ఎంచుకోండి",
    howLook: "ఇది ఇలా కనిపిస్తుంది",
    onlyYou: "దీన్ని మీరు మాత్రమే చూడగలరు",
    whereCnr: "CNR ఎక్కడ ఉంటుంది?",
    whereCnrText: "కోర్టు ఆదేశం లేదా సమన్లపై పైభాగంలో ఉండే 16 అక్షరాల నంబర్, ఉదా. MHPU010012342023.",
    hint: "CNR ఇవ్వండి, లేదా ఇరుపక్షాల పేర్లు",
  },
  gu: {
    drop: "નોટિસ, સમન્સ કે હુકમ અહીં મૂકો. તારીખ તેને વાંચશે, અને ઉમેરતા પહેલાં તમે દરેક વિગત તપાસો.",
    choose: "ફોટો પસંદ કરો",
    howLook: "આ આવું દેખાશે",
    onlyYou: "આ ફક્ત તમે જ જોઈ શકો",
    whereCnr: "CNR ક્યાં હોય?",
    whereCnrText: "કોર્ટના હુકમ કે સમન્સમાં સૌથી ઉપર લખેલો 16 અક્ષરનો નંબર, જેમ કે MHPU010012342023.",
    hint: "CNR આપો, અથવા બંને પક્ષનાં નામ",
  },
  kn: {
    drop: "ನೋಟಿಸ್, ಸಮನ್ಸ್ ಅಥವಾ ಆದೇಶವನ್ನು ಇಲ್ಲಿ ಹಾಕಿ. ತಾರೀಖ್ ಅದನ್ನು ಓದುತ್ತದೆ; ಸೇರಿಸುವ ಮೊದಲು ನೀವು ಪ್ರತಿ ವಿವರವನ್ನು ಪರಿಶೀಲಿಸಿ.",
    choose: "ಫೋಟೋ ಆಯ್ಕೆಮಾಡಿ",
    howLook: "ಇದು ಹೀಗೆ ಕಾಣುತ್ತದೆ",
    onlyYou: "ಇದನ್ನು ನೀವು ಮಾತ್ರ ನೋಡಬಹುದು",
    whereCnr: "CNR ಎಲ್ಲಿರುತ್ತದೆ?",
    whereCnrText: "ನ್ಯಾಯಾಲಯದ ಆದೇಶ ಅಥವಾ ಸಮನ್ಸ್‌ನ ಮೇಲ್ಭಾಗದಲ್ಲಿರುವ 16 ಅಕ್ಷರಗಳ ಸಂಖ್ಯೆ, ಉದಾ. MHPU010012342023.",
    hint: "CNR ಕೊಡಿ, ಅಥವಾ ಎರಡೂ ಕಡೆಯವರ ಹೆಸರು",
  },
  ml: {
    drop: "നോട്ടീസ്, സമൻസ് അല്ലെങ്കിൽ ഉത്തരവ് ഇവിടെ ഇടുക. താരീഖ് അത് വായിക്കും; ചേർക്കും മുമ്പ് ഓരോ വിവരവും നിങ്ങൾ പരിശോധിക്കുക.",
    choose: "ഫോട്ടോ തിരഞ്ഞെടുക്കുക",
    howLook: "ഇത് ഇങ്ങനെ കാണും",
    onlyYou: "ഇത് നിങ്ങൾക്ക് മാത്രമേ കാണാനാകൂ",
    whereCnr: "CNR എവിടെയാണ്?",
    whereCnrText: "കോടതി ഉത്തരവിലോ സമൻസിലോ ഏറ്റവും മുകളിലുള്ള 16 അക്ഷര നമ്പർ, ഉദാ. MHPU010012342023.",
    hint: "CNR നൽകുക, അല്ലെങ്കിൽ ഇരുകക്ഷികളുടെയും പേരുകൾ",
  },
  pa: {
    drop: "ਨੋਟਿਸ, ਸੰਮਨ ਜਾਂ ਹੁਕਮ ਇੱਥੇ ਪਾਓ। ਤਾਰੀਖ਼ ਉਸਨੂੰ ਪੜ੍ਹੇਗਾ, ਅਤੇ ਜੋੜਨ ਤੋਂ ਪਹਿਲਾਂ ਤੁਸੀਂ ਹਰ ਵੇਰਵਾ ਜਾਂਚ ਲਓ।",
    choose: "ਫ਼ੋਟੋ ਚੁਣੋ",
    howLook: "ਇਹ ਇਸ ਤਰ੍ਹਾਂ ਦਿਸੇਗਾ",
    onlyYou: "ਇਸਨੂੰ ਸਿਰਫ਼ ਤੁਸੀਂ ਵੇਖ ਸਕਦੇ ਹੋ",
    whereCnr: "CNR ਕਿੱਥੇ ਹੁੰਦਾ ਹੈ?",
    whereCnrText: "ਅਦਾਲਤ ਦੇ ਹੁਕਮ ਜਾਂ ਸੰਮਨ ਦੇ ਸਭ ਤੋਂ ਉੱਪਰ ਲਿਖਿਆ 16 ਅੱਖਰਾਂ ਦਾ ਨੰਬਰ, ਜਿਵੇਂ MHPU010012342023।",
    hint: "CNR ਦਿਓ, ਜਾਂ ਦੋਵਾਂ ਧਿਰਾਂ ਦੇ ਨਾਂ",
  },
};
