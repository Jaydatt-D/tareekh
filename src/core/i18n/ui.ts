// On-screen labels for the litigant app. Five languages are inline here; the
// other five are in ui-more.ts.
// Follow-up chips carry the sentence they stand for, so tapping a chip and
// saying the sentence go through exactly the same understanding step.

import type { BaseLang, Lang, PhraseLang } from "@/core/domain/types";
import { MORE_UI } from "@/core/i18n/ui-more";
import { phraseLang } from "@/core/i18n/languages";

export type FollowUpChip = { key: "last" | "next_step" | "journey" | "remind" | "legal_help" | "next_date"; label: string; say: string };

export type UiLabels = {
  tagline: string;
  tapToSpeak: string;
  listening: string;
  thinking: string;
  speaking: string;
  photo: string;
  typeInstead: string;
  typePlaceholder: string;
  send: string;
  replay: string;
  stop: string;
  yes: string;
  no: string;
  remind: string;
  legalHelp: string;
  nextDate: string;
  lastHearing: string;
  nextTime: string;
  journey: string;
  stepOf: (s: number, t: number) => string;
  /** Continue on Telegram; {bot} is the bot's @username. */
  tgContinue: string;
  tgLinked: string;
  tgDisconnect: string;
  tgCode: string;
  tgCodeHint: string;
  remindTelegram: string;
  tgClaimAsk: string;
  tgClaimYes: string;
  /** {name}: the Telegram account asking to link. */
  tgConfirmAsk: string;
  fromPaper: string;
  asTold: string;
  liveData: string;
  savedCopy: string;
  checked: string;
  myCases: string;
  newQuestion: string;
  /** The sidebar's and dock's way back to asking. */
  ask: string;
  /** Older chats on this device, and starting a new one. */
  chats: string;
  newChat: string;
  deleteChat: string;
  youSaid: string;
  tryDemo: string;
  noMic: string;
  micDenied: string;
  latestOrder: string;
  photoWords: string;
  sampleOrder: string;
  savedAnswer: string;
  courtOrderNote: string;
  courtWords: string;
  whySays: string;
  remindHint: string;
  disclaimer: string;
  phoneCall: string;
  removed: string;
  lsa: string;
  theme: string;
  themeLight: string;
  themeDark: string;
  themeSystem: string;
  days: (n: number) => string;
  pending: string;
  hearings: string;
  disposedOn: string;
  reminderSet: (d: string) => string;
  phonePrompt: string;
  phonePlaceholder: string;
  helpline: string;
  callNow: string;
  followUps: FollowUpChip[];
  voiceOnlyHint: string;
  speakerOff: string;
  offline: string;
  howItWorks: string;
  console: string;
  /** The way in for lawyers (/lawyer). */
  lawyerLogin: string;
  openCase: string;
  share: string;
  emptyCases: string;
  forFamily: string;
  orTry: string;
  photoShort: string;
  typeShort: string;
  listen: string;
  chooseLanguage: string;
  autoLanguage: string;
  fileOpensHere: string;
  close: string;
  // The sound button, named for what a tap does.
  soundOn: string;
  soundOff: string;
  /** Shown when the phone would not play a reply by itself. */
  tapToListen: string;
  photoTooBig: string;
  /** A saved hearing date that is already over. */
  datePassed: string;
  /** A shared phone: start fresh for the next person. */
  newPerson: string;
  newPersonAsk: string;
  newPersonYes: string;
  // Names read out by screen readers.
  conversation: string;
  caseFile: string;
  remove: string;
  syncing: string;
  mainNav: string;
  more: string;
  remindBy: string;
};

const BASE: Record<BaseLang, UiLabels> = {
  hi: {
    tagline: "आपका केस, आपकी भाषा में",
    tapToSpeak: "बोलने के लिए दबाएँ",
    listening: "सुन रहा हूँ… बोलना ख़त्म हो तो दबाएँ",
    thinking: "देख रहा हूँ…",
    speaking: "बोल रहा हूँ…",
    photo: "कोर्ट काग़ज़ की फ़ोटो",
    typeInstead: "लिखकर पूछें",
    typePlaceholder: "जैसे: राम प्रसाद बनाम श्याम लाल, पटना",
    send: "भेजें",
    replay: "फिर सुनें",
    stop: "रोकें",
    yes: "हाँ, सही है",
    no: "नहीं",
    remind: "याद दिलाएँ",
    legalHelp: "मुफ़्त क़ानूनी मदद",
    nextDate: "अगली तारीख़",
    lastHearing: "पिछली बार",
    nextTime: "अगली बार",
    journey: "केस का सफ़र",
    stepOf: (s, t) => `${t} में से ${s}वाँ पड़ाव`,
    tgContinue: "Telegram पर जारी रखें",
    tgLinked: "Telegram से जुड़ा ✓",
    tgDisconnect: "हटाएँ",
    tgCode: "या यह कोड @{bot} को भेजिए:",
    tgCodeHint: "10 मिनट तक चलेगा",
    remindTelegram: "Telegram पर याद दिलाएँ",
    tgClaimAsk: "क्या इस ऐप को अपनी Telegram चैट से जोड़ें? तभी हाँ कहें जब लिंक आपने ख़ुद खोला हो।",
    tgClaimYes: "हाँ, जोड़ें",
    tgConfirmAsk: "Telegram पर {name} इस ऐप से जुड़ना चाहते हैं। हाँ तभी कहें जब यह आपका Telegram हो।",
    fromPaper: "आपके काग़ज़ से",
    asTold: "जैसा आपने बताया",
    liveData: "eCourts से",
    savedCopy: "सहेजी हुई जानकारी",
    checked: "जाँचा गया",
    myCases: "मेरे केस",
    newQuestion: "नया सवाल",
    ask: "पूछें",
    chats: "पुरानी बातचीत",
    newChat: "नई बातचीत",
    deleteChat: "बातचीत हटाएँ",
    youSaid: "आपने कहा",
    tryDemo: "बोलकर देखें",
    noMic: "इस ब्राउज़र में आवाज़ से बोलना नहीं चलता। नीचे दिए वाक्य दबाएँ या लिखकर पूछें।",
    micDenied: "माइक की अनुमति नहीं मिली। ब्राउज़र में माइक चालू कीजिए, या लिखकर पूछें।",
    latestOrder: "आख़िरी आदेश (कोर्ट के शब्दों में)",
    photoWords: "फ़ोटो में लिखा आदेश",
    sampleOrder: "नमूना कोर्ट आदेश आज़माइए",
    savedAnswer: "इंटरनेट नहीं है: यह आज का सहेजा हुआ जवाब है।",
    courtOrderNote: "यह कोर्ट की मूल भाषा है। ऊपर आसान शब्दों में समझाया गया है।",
    courtWords: "कोर्ट के शब्द",
    whySays: "तारीख़ यह क्यों कह रहा है",
    remindHint: "हर सुनवाई से दो दिन पहले। तारीख़ बदले तो नई तारीख़ बताएँगे।",
    disclaimer: "तारीख़ कोर्ट का रिकॉर्ड समझाता है और सामान्य सलाह देता है। मुफ़्त वकील इसे जाँच सकते हैं: 15100",
    phoneCall: "फ़ोन कॉल",
    removed: "हटाया गया",
    lsa: "क़ानूनी सेवा प्राधिकरण",
    theme: "थीम",
    themeLight: "उजला",
    themeDark: "गहरा",
    themeSystem: "डिवाइस जैसा",
    days: (n) => `${n} दिन`,
    pending: "केस चलते हुए",
    hearings: "सुनवाइयाँ",
    disposedOn: "निपटारा",
    reminderSet: (d) => `${d} से पहले याद दिलाया जाएगा`,
    phonePrompt: "रिमाइंडर के लिए मोबाइल नंबर",
    phonePlaceholder: "10 अंक का नंबर",
    helpline: "विधिक सेवा हेल्पलाइन",
    callNow: "अभी कॉल करें",
    followUps: [
      { key: "last", label: "पिछली बार क्या हुआ?", say: "पिछली बार क्या हुआ?" },
      { key: "next_step", label: "आगे क्या होगा?", say: "आगे क्या होगा?" },
      { key: "journey", label: "केस कहाँ तक पहुँचा?", say: "केस कहाँ तक पहुँचा, कितना बचा?" },
    ],
    voiceOnlyHint: "बिना पढ़े भी: बस बोलिए और सुनिए",
    speakerOff: "आवाज़ बंद",
    offline: "इंटरनेट नहीं है। जुड़ते ही दोबारा कोशिश करें।",
    howItWorks: "कैसे काम करता है",
    console: "कंसोल",
    lawyerLogin: "वकील लॉगिन",
    openCase: "पूरा केस देखें",
    share: "परिवार को भेजें",
    emptyCases: "अभी कोई केस नहीं। ऊपर माइक दबाकर अपने केस के बारे में बोलिए।",
    forFamily: "परिवार के सदस्य के लिए (जैसे माता-पिता)",
    orTry: "या यह आज़माएँ",
    photoShort: "फ़ोटो",
    typeShort: "लिखें",
    listen: "सुनिए",
    chooseLanguage: "भाषा चुनें",
    autoLanguage: "अपने आप",
    fileOpensHere: "आपका केस यहाँ खुलेगा",
    close: "बंद करें",
    soundOn: "आवाज़ चालू करें",
    soundOff: "आवाज़ बंद करें",
    tapToListen: "सुनने के लिए दबाएँ",
    photoTooBig: "फ़ोटो बहुत बड़ी है। कृपया छोटी फ़ोटो भेजें।",
    datePassed: "यह तारीख़ निकल गई। फिर से देखें",
    newPerson: "इस फ़ोन पर नया व्यक्ति",
    newPersonAsk: "नए व्यक्ति के लिए नई शुरुआत करें? इस फ़ोन पर सहेजे केस अब यहाँ नहीं दिखेंगे।",
    newPersonYes: "हाँ, नई शुरुआत करें",
    conversation: "बातचीत",
    caseFile: "केस की फ़ाइल",
    remove: "हटाएँ",
    syncing: "अपडेट हो रहा है…",
    mainNav: "मुख्य",
    more: "और",
    remindBy: "कैसे याद दिलाएँ",
  },
  en: {
    tagline: "Your court case, in your language",
    tapToSpeak: "Tap to speak",
    listening: "Listening… tap when you finish",
    thinking: "Looking it up…",
    speaking: "Speaking…",
    photo: "Photo of court paper",
    typeInstead: "Type instead",
    typePlaceholder: "e.g. Ram Prasad vs Shyam Lal, Patna",
    send: "Send",
    replay: "Replay",
    stop: "Stop",
    yes: "Yes, that's right",
    no: "No",
    remind: "Remind me",
    legalHelp: "Free legal help",
    nextDate: "Next date",
    lastHearing: "Last time",
    nextTime: "Next time",
    journey: "Case journey",
    stepOf: (s, t) => `Step ${s} of ${t}`,
    tgContinue: "Continue on Telegram",
    tgLinked: "Linked to Telegram ✓",
    tgDisconnect: "Disconnect",
    tgCode: "Or send this code to @{bot}:",
    tgCodeHint: "Works for 10 minutes",
    remindTelegram: "Remind me on Telegram",
    tgClaimAsk: "Link this app to your Telegram chat? Say yes only if you opened the link yourself.",
    tgClaimYes: "Yes, link",
    tgConfirmAsk: "Telegram {name} wants to link to this app. Say yes only if this is your Telegram.",
    fromPaper: "From your paper",
    asTold: "As you told me",
    liveData: "From eCourts",
    savedCopy: "Saved copy",
    checked: "Checked",
    myCases: "My cases",
    newQuestion: "New question",
    ask: "Ask",
    chats: "Chats",
    newChat: "New chat",
    deleteChat: "Delete chat",
    youSaid: "You said",
    tryDemo: "Try saying",
    noMic: "Voice input isn't available in this browser. Tap a sentence below or type your question.",
    micDenied: "Microphone permission was denied. Allow the mic in your browser, or type instead.",
    latestOrder: "Latest order (in the court's words)",
    photoWords: "The order, as read from the photo",
    sampleOrder: "Try a sample court order",
    savedAnswer: "No internet: this is a saved answer from today.",
    courtOrderNote: "This is the court's original wording. The plain explanation is above.",
    courtWords: "Court's words",
    whySays: "Why Tareekh says this",
    remindHint: "Two days before each hearing. If the date changes, you'll hear the new one.",
    disclaimer: "Tareekh explains the court record and gives general advice. A free lawyer can check it: 15100",
    phoneCall: "Phone call",
    removed: "Removed",
    lsa: "Legal Services Authority",
    theme: "Theme",
    themeLight: "Light",
    themeDark: "Dark",
    themeSystem: "Match device",
    days: (n) => `${n} days`,
    pending: "Pending for",
    hearings: "Hearings",
    disposedOn: "Disposed",
    reminderSet: (d) => `You'll be reminded before ${d}`,
    phonePrompt: "Mobile number for reminders",
    phonePlaceholder: "10-digit number",
    helpline: "Legal services helpline",
    callNow: "Call now",
    followUps: [
      { key: "last", label: "What happened last time?", say: "What happened last time?" },
      { key: "next_step", label: "What happens next?", say: "What happens next?" },
      { key: "journey", label: "How far along is my case?", say: "How far along is my case, which stage?" },
    ],
    voiceOnlyHint: "No reading needed: just speak and listen",
    speakerOff: "Sound off",
    offline: "You're offline. Try again once you're connected.",
    howItWorks: "How it works",
    console: "Console",
    lawyerLogin: "Lawyer sign in",
    openCase: "Open full case",
    share: "Send to family",
    emptyCases: "No cases yet. Tap the mic above and tell Tareekh about your case.",
    forFamily: "For a family member (e.g. a parent)",
    orTry: "Or try",
    photoShort: "Photo",
    typeShort: "Type",
    listen: "Listen",
    chooseLanguage: "Choose language",
    autoLanguage: "Automatic",
    fileOpensHere: "Your case file opens here",
    close: "Close",
    soundOn: "Turn sound on",
    soundOff: "Turn sound off",
    tapToListen: "Tap to listen",
    photoTooBig: "This photo is too big. Please send a smaller photo.",
    datePassed: "This date has passed. Check again",
    newPerson: "New person on this phone",
    newPersonAsk: "Start fresh for a new person? The cases saved on this phone will no longer show here.",
    newPersonYes: "Yes, start fresh",
    conversation: "Conversation",
    caseFile: "Case file",
    remove: "Remove",
    syncing: "Updating…",
    mainNav: "Main",
    more: "More",
    remindBy: "How to remind you",
  },
  mr: {
    tagline: "तुमची केस, तुमच्या भाषेत",
    tapToSpeak: "बोलण्यासाठी दाबा",
    listening: "ऐकत आहे… बोलून झाल्यावर दाबा",
    thinking: "पाहत आहे…",
    speaking: "बोलत आहे…",
    photo: "कोर्ट कागदाचा फोटो",
    typeInstead: "लिहून विचारा",
    typePlaceholder: "उदा: सुनीता पवार विरुद्ध गणेश शिंदे, पुणे",
    send: "पाठवा",
    replay: "पुन्हा ऐका",
    stop: "थांबवा",
    yes: "हो, बरोबर",
    no: "नाही",
    remind: "आठवण करा",
    legalHelp: "मोफत कायदेशीर मदत",
    nextDate: "पुढची तारीख",
    lastHearing: "मागच्या वेळी",
    nextTime: "पुढच्या वेळी",
    journey: "केसचा प्रवास",
    stepOf: (s, t) => `${t} पैकी ${s}वा टप्पा`,
    tgContinue: "Telegram वर पुढे चला",
    tgLinked: "Telegram शी जोडले ✓",
    tgDisconnect: "काढा",
    tgCode: "किंवा हा कोड @{bot} ला पाठवा:",
    tgCodeHint: "10 मिनिटे चालेल",
    remindTelegram: "Telegram वर आठवण करा",
    tgClaimAsk: "हे ॲप तुमच्या Telegram चॅटशी जोडायचे? लिंक तुम्ही स्वतः उघडली असेल तरच हो म्हणा.",
    tgClaimYes: "हो, जोडा",
    tgConfirmAsk: "Telegram वरील {name} या ॲपशी जोडू इच्छितात. हे तुमचे Telegram असेल तरच हो म्हणा.",
    fromPaper: "तुमच्या कागदावरून",
    asTold: "तुम्ही सांगितल्याप्रमाणे",
    liveData: "eCourts वरून",
    savedCopy: "जतन केलेली माहिती",
    checked: "तपासले",
    myCases: "माझ्या केसेस",
    newQuestion: "नवीन प्रश्न",
    ask: "विचारा",
    chats: "जुनी संभाषणे",
    newChat: "नवीन संभाषण",
    deleteChat: "संभाषण काढा",
    youSaid: "तुम्ही म्हणालात",
    tryDemo: "बोलून पाहा",
    noMic: "या ब्राउझरमध्ये आवाजाने बोलता येत नाही. खालील वाक्य दाबा किंवा लिहून विचारा.",
    micDenied: "माइकची परवानगी मिळाली नाही. ब्राउझरमध्ये माइक सुरू करा, किंवा लिहून विचारा.",
    latestOrder: "शेवटचा आदेश (कोर्टाच्या शब्दांत)",
    photoWords: "फोटोतील आदेश",
    sampleOrder: "नमुना कोर्ट आदेश वापरून पाहा",
    savedAnswer: "इंटरनेट नाही: हे आजचे जतन केलेले उत्तर आहे.",
    courtOrderNote: "हे कोर्टाचे मूळ शब्द आहेत. वर सोप्या भाषेत समजावले आहे.",
    courtWords: "कोर्टाचे शब्द",
    whySays: "तारीख़ हे का सांगते",
    remindHint: "प्रत्येक सुनावणीच्या दोन दिवस आधी. तारीख बदलली तर नवी तारीख कळवू.",
    disclaimer: "तारीख कोर्टाचा रेकॉर्ड समजावतो आणि सर्वसाधारण सल्ला देतो. मोफत वकील तो तपासू शकतात: 15100",
    phoneCall: "फोन कॉल",
    removed: "काढले",
    lsa: "विधी सेवा प्राधिकरण",
    theme: "थीम",
    themeLight: "फिकट",
    themeDark: "गडद",
    themeSystem: "डिव्हाइसप्रमाणे",
    days: (n) => `${n} दिवस`,
    pending: "केस चालू",
    hearings: "सुनावण्या",
    disposedOn: "निकाली",
    reminderSet: (d) => `${d} च्या आधी आठवण करून दिली जाईल`,
    phonePrompt: "रिमाइंडरसाठी मोबाइल नंबर",
    phonePlaceholder: "10 अंकी नंबर",
    helpline: "विधी सेवा हेल्पलाइन",
    callNow: "आता फोन करा",
    followUps: [
      { key: "last", label: "मागच्या वेळी काय झाले?", say: "मागच्या वेळी काय झाले?" },
      { key: "next_step", label: "पुढे काय होईल?", say: "पुढे काय होईल?" },
      { key: "journey", label: "केस कुठपर्यंत आली?", say: "केस किती बाकी आहे, कोणत्या टप्प्यावर?" },
    ],
    voiceOnlyHint: "वाचायची गरज नाही: फक्त बोला आणि ऐका",
    speakerOff: "आवाज बंद",
    offline: "इंटरनेट नाही. जोडल्यावर पुन्हा प्रयत्न करा.",
    howItWorks: "कसे काम करते",
    console: "कन्सोल",
    lawyerLogin: "वकील लॉगिन",
    openCase: "पूर्ण केस पाहा",
    share: "कुटुंबाला पाठवा",
    emptyCases: "अजून केस नाही. वर माइक दाबून तुमच्या केसबद्दल बोला.",
    forFamily: "कुटुंबातील व्यक्तीसाठी (उदा. आई-वडील)",
    orTry: "किंवा हे वापरून पाहा",
    photoShort: "फोटो",
    typeShort: "लिहा",
    listen: "ऐका",
    chooseLanguage: "भाषा निवडा",
    autoLanguage: "आपोआप",
    fileOpensHere: "तुमची केस इथे उघडेल",
    close: "बंद करा",
    soundOn: "आवाज चालू करा",
    soundOff: "आवाज बंद करा",
    tapToListen: "ऐकण्यासाठी दाबा",
    photoTooBig: "फोटो खूप मोठा आहे. कृपया लहान फोटो पाठवा.",
    datePassed: "ही तारीख होऊन गेली. पुन्हा पाहा",
    newPerson: "या फोनवर नवीन व्यक्ती",
    newPersonAsk: "नवीन व्यक्तीसाठी नव्याने सुरू करायचे? या फोनवर जतन केलेल्या केसेस आता इथे दिसणार नाहीत.",
    newPersonYes: "हो, नव्याने सुरू करा",
    conversation: "संभाषण",
    caseFile: "केसची फाइल",
    remove: "काढा",
    syncing: "अपडेट होत आहे…",
    mainNav: "मुख्य",
    more: "आणखी",
    remindBy: "आठवण कशी करायची",
  },
  bn: {
    tagline: "আপনার মামলা, আপনার ভাষায়",
    tapToSpeak: "বলতে চাপুন",
    listening: "শুনছি… বলা শেষ হলে চাপুন",
    thinking: "দেখছি…",
    speaking: "বলছি…",
    photo: "কোর্টের কাগজের ছবি",
    typeInstead: "লিখে জিজ্ঞেস করুন",
    typePlaceholder: "যেমন: রফিক শেখ বনাম অঞ্জলি ঘোষ, কলকাতা",
    send: "পাঠান",
    replay: "আবার শুনুন",
    stop: "থামান",
    yes: "হ্যাঁ, ঠিক",
    no: "না",
    remind: "মনে করিয়ে দিন",
    legalHelp: "বিনামূল্যে আইনি সাহায্য",
    nextDate: "পরের তারিখ",
    lastHearing: "গতবার",
    nextTime: "পরের বার",
    journey: "মামলার যাত্রা",
    stepOf: (s, t) => `${t}টির মধ্যে ${s} নম্বর ধাপ`,
    tgContinue: "Telegram-এ চালিয়ে যান",
    tgLinked: "Telegram-এর সঙ্গে যুক্ত ✓",
    tgDisconnect: "বিচ্ছিন্ন করুন",
    tgCode: "অথবা এই কোডটি @{bot}-কে পাঠান:",
    tgCodeHint: "১০ মিনিট চলবে",
    remindTelegram: "Telegram-এ মনে করিয়ে দিন",
    tgClaimAsk: "এই অ্যাপটি আপনার Telegram চ্যাটের সঙ্গে যুক্ত করবেন? লিংকটি নিজে খুলে থাকলে তবেই হ্যাঁ বলুন।",
    tgClaimYes: "হ্যাঁ, যুক্ত করুন",
    tgConfirmAsk: "Telegram-এর {name} এই অ্যাপের সঙ্গে যুক্ত হতে চান। এটি আপনার Telegram হলে তবেই হ্যাঁ বলুন।",
    fromPaper: "আপনার কাগজ থেকে",
    asTold: "আপনি যেমন বললেন",
    liveData: "eCourts থেকে",
    savedCopy: "সংরক্ষিত তথ্য",
    checked: "যাচাই",
    myCases: "আমার মামলা",
    newQuestion: "নতুন প্রশ্ন",
    ask: "জিজ্ঞাসা করুন",
    chats: "আগের কথোপকথন",
    newChat: "নতুন কথোপকথন",
    deleteChat: "কথোপকথন মুছুন",
    youSaid: "আপনি বললেন",
    tryDemo: "বলে দেখুন",
    noMic: "এই ব্রাউজারে কথা বলে লেখা যায় না। নিচের বাক্য চাপুন বা লিখে জিজ্ঞেস করুন।",
    micDenied: "মাইকের অনুমতি পাওয়া যায়নি। ব্রাউজারে মাইক চালু করুন, বা লিখে জিজ্ঞেস করুন।",
    latestOrder: "শেষ আদেশ (কোর্টের ভাষায়)",
    photoWords: "ছবিতে লেখা আদেশ",
    sampleOrder: "একটি নমুনা আদালতের আদেশ দেখুন",
    savedAnswer: "ইন্টারনেট নেই: এটি আজকের সংরক্ষিত উত্তর।",
    courtOrderNote: "এটি কোর্টের মূল ভাষা। উপরে সহজ করে বোঝানো হয়েছে।",
    courtWords: "কোর্টের ভাষা",
    whySays: "তারিখ কেন এটা বলছে",
    remindHint: "প্রতিটি শুনানির দুদিন আগে। তারিখ বদলালে নতুন তারিখ জানাব।",
    disclaimer: "তারিখ আদালতের রেকর্ড বুঝিয়ে দেয় আর সাধারণ পরামর্শ দেয়। বিনামূল্যে উকিল তা দেখে দিতে পারেন: 15100",
    phoneCall: "ফোন কল",
    removed: "সরানো হয়েছে",
    lsa: "আইনি পরিষেবা কর্তৃপক্ষ",
    theme: "থিম",
    themeLight: "হালকা",
    themeDark: "গাঢ়",
    themeSystem: "ডিভাইস অনুযায়ী",
    days: (n) => `${n} দিন`,
    pending: "মামলা চলছে",
    hearings: "শুনানি",
    disposedOn: "নিষ্পত্তি",
    reminderSet: (d) => `${d}-এর আগে মনে করিয়ে দেওয়া হবে`,
    phonePrompt: "রিমাইন্ডারের জন্য মোবাইল নম্বর",
    phonePlaceholder: "১০ সংখ্যার নম্বর",
    helpline: "আইনি পরিষেবা হেল্পলাইন",
    callNow: "এখনই ফোন করুন",
    followUps: [
      { key: "last", label: "গতবার কী হয়েছিল?", say: "গতবার কী হয়েছিল?" },
      { key: "next_step", label: "এরপর কী হবে?", say: "এরপর কী হবে?" },
      { key: "journey", label: "মামলা কতদূর এগোল?", say: "মামলা কোন পর্যায়ে আছে?" },
    ],
    voiceOnlyHint: "পড়তে হবে না: শুধু বলুন আর শুনুন",
    speakerOff: "শব্দ বন্ধ",
    offline: "ইন্টারনেট নেই। সংযোগ হলে আবার চেষ্টা করুন।",
    howItWorks: "কীভাবে কাজ করে",
    console: "কনসোল",
    lawyerLogin: "আইনজীবী লগইন",
    openCase: "পুরো মামলা দেখুন",
    share: "পরিবারকে পাঠান",
    emptyCases: "এখনও কোনো মামলা নেই। উপরে মাইক চেপে আপনার মামলার কথা বলুন।",
    forFamily: "পরিবারের সদস্যের জন্য (যেমন মা-বাবা)",
    orTry: "অথবা এটা চেষ্টা করুন",
    photoShort: "ছবি",
    typeShort: "লিখুন",
    listen: "শুনুন",
    chooseLanguage: "ভাষা বেছে নিন",
    autoLanguage: "স্বয়ংক্রিয়",
    fileOpensHere: "আপনার মামলা এখানে খুলবে",
    close: "বন্ধ করুন",
    soundOn: "শব্দ চালু করুন",
    soundOff: "শব্দ বন্ধ করুন",
    tapToListen: "শুনতে চাপুন",
    photoTooBig: "ছবিটি খুব বড়। দয়া করে ছোট ছবি পাঠান।",
    datePassed: "এই তারিখ পেরিয়ে গেছে। আবার দেখুন",
    newPerson: "এই ফোনে নতুন মানুষ",
    newPersonAsk: "নতুন মানুষের জন্য নতুন করে শুরু করবেন? এই ফোনে রাখা মামলাগুলি আর এখানে দেখাবে না।",
    newPersonYes: "হ্যাঁ, নতুন করে শুরু করুন",
    conversation: "কথোপকথন",
    caseFile: "মামলার ফাইল",
    remove: "সরান",
    syncing: "আপডেট হচ্ছে…",
    mainNav: "প্রধান",
    more: "আরও",
    remindBy: "কীভাবে মনে করাব",
  },
  ta: {
    tagline: "உங்கள் வழக்கு, உங்கள் மொழியில்",
    tapToSpeak: "பேச அழுத்தவும்",
    listening: "கேட்கிறேன்… பேசி முடித்ததும் அழுத்தவும்",
    thinking: "பார்க்கிறேன்…",
    speaking: "பேசுகிறேன்…",
    photo: "நீதிமன்ற காகிதத்தின் புகைப்படம்",
    typeInstead: "எழுதிக் கேளுங்கள்",
    typePlaceholder: "எ.கா: முருகன் எதிர் செல்வி, சென்னை",
    send: "அனுப்பு",
    replay: "மீண்டும் கேள்",
    stop: "நிறுத்து",
    yes: "ஆம், சரி",
    no: "இல்லை",
    remind: "நினைவூட்டு",
    legalHelp: "இலவச சட்ட உதவி",
    nextDate: "அடுத்த தேதி",
    lastHearing: "கடந்த முறை",
    nextTime: "அடுத்த முறை",
    journey: "வழக்கின் பயணம்",
    stepOf: (s, t) => `${t} கட்டங்களில் ${s}-வது`,
    tgContinue: "Telegram-இல் தொடருங்கள்",
    tgLinked: "Telegram உடன் இணைந்தது ✓",
    tgDisconnect: "துண்டி",
    tgCode: "அல்லது இந்தக் குறியீட்டை @{bot}-க்கு அனுப்புங்கள்:",
    tgCodeHint: "10 நிமிடம் வேலை செய்யும்",
    remindTelegram: "Telegram-இல் நினைவூட்டு",
    tgClaimAsk: "இந்தச் செயலியை உங்கள் Telegram அரட்டையுடன் இணைக்கவா? இணைப்பை நீங்களே திறந்திருந்தால் மட்டும் ஆம் சொல்லுங்கள்.",
    tgClaimYes: "ஆம், இணை",
    tgConfirmAsk: "Telegram-இல் {name} இந்தச் செயலியுடன் இணைய விரும்புகிறார். இது உங்கள் Telegram என்றால் மட்டும் ஆம் சொல்லுங்கள்.",
    fromPaper: "உங்கள் காகிதத்திலிருந்து",
    asTold: "நீங்கள் சொன்னபடி",
    liveData: "eCourts இலிருந்து",
    savedCopy: "சேமித்த தகவல்",
    checked: "சரிபார்த்தது",
    myCases: "என் வழக்குகள்",
    newQuestion: "புதிய கேள்வி",
    ask: "கேளுங்கள்",
    chats: "பழைய உரையாடல்கள்",
    newChat: "புதிய உரையாடல்",
    deleteChat: "உரையாடலை நீக்கு",
    youSaid: "நீங்கள் சொன்னது",
    tryDemo: "சொல்லிப் பாருங்கள்",
    noMic: "இந்த உலாவியில் குரல் உள்ளீடு இல்லை. கீழே உள்ள வாக்கியத்தை அழுத்தவும் அல்லது எழுதிக் கேளுங்கள்.",
    micDenied: "மைக் அனுமதி கிடைக்கவில்லை. உலாவியில் மைக்கை இயக்கவும், அல்லது எழுதிக் கேளுங்கள்.",
    latestOrder: "கடைசி உத்தரவு (நீதிமன்றத்தின் வார்த்தைகளில்)",
    photoWords: "புகைப்படத்தில் உள்ள உத்தரவு",
    sampleOrder: "மாதிரி நீதிமன்ற உத்தரவை முயலுங்கள்",
    savedAnswer: "இணையம் இல்லை: இது இன்று சேமித்த பதில்.",
    courtOrderNote: "இது நீதிமன்றத்தின் மூல வார்த்தைகள். மேலே எளிமையாக விளக்கப்பட்டுள்ளது.",
    courtWords: "நீதிமன்ற வார்த்தைகள்",
    whySays: "தாரீக் இதை ஏன் சொல்கிறது",
    remindHint: "ஒவ்வொரு விசாரணைக்கும் இரண்டு நாள் முன். தேதி மாறினால் புதிய தேதியைச் சொல்வோம்.",
    disclaimer: "தாரீக் நீதிமன்றப் பதிவை விளக்கி, பொதுவான ஆலோசனை தருகிறது. இலவச வழக்கறிஞர் சரிபார்க்கலாம்: 15100",
    phoneCall: "தொலைபேசி அழைப்பு",
    removed: "நீக்கப்பட்டது",
    lsa: "சட்ட சேவைகள் ஆணையம்",
    theme: "தீம்",
    themeLight: "வெளிர்",
    themeDark: "இருள்",
    themeSystem: "சாதனத்தின்படி",
    days: (n) => `${n} நாட்கள்`,
    pending: "நிலுவையில்",
    hearings: "விசாரணைகள்",
    disposedOn: "முடிந்தது",
    reminderSet: (d) => `${d}-க்கு முன் நினைவூட்டப்படும்`,
    phonePrompt: "நினைவூட்டலுக்கான மொபைல் எண்",
    phonePlaceholder: "10 இலக்க எண்",
    helpline: "சட்டப் பணிகள் உதவி எண்",
    callNow: "இப்போது அழையுங்கள்",
    followUps: [
      { key: "last", label: "கடந்த முறை என்ன நடந்தது?", say: "கடந்த முறை என்ன நடந்தது?" },
      { key: "next_step", label: "அடுத்து என்ன?", say: "அடுத்து என்ன?" },
      { key: "journey", label: "வழக்கு எந்த கட்டம்?", say: "வழக்கு எந்த கட்டத்தில் உள்ளது?" },
    ],
    voiceOnlyHint: "படிக்கத் தேவையில்லை: பேசுங்கள், கேளுங்கள்",
    speakerOff: "ஒலி அணை",
    offline: "இணையம் இல்லை. இணைந்ததும் மீண்டும் முயற்சிக்கவும்.",
    howItWorks: "எப்படி வேலை செய்கிறது",
    console: "கன்சோல்",
    lawyerLogin: "வழக்கறிஞர் உள்நுழைவு",
    openCase: "முழு வழக்கைப் பார்",
    share: "குடும்பத்துக்கு அனுப்பு",
    emptyCases: "இன்னும் வழக்கு இல்லை. மேலே மைக்கை அழுத்தி உங்கள் வழக்கைப் பற்றிச் சொல்லுங்கள்.",
    forFamily: "குடும்ப உறுப்பினருக்காக (எ.கா. பெற்றோர்)",
    orTry: "அல்லது இதை முயற்சிக்கவும்",
    photoShort: "படம்",
    typeShort: "எழுத",
    listen: "கேளுங்கள்",
    chooseLanguage: "மொழியைத் தேர்ந்தெடுக்கவும்",
    autoLanguage: "தானாக",
    fileOpensHere: "உங்கள் வழக்கு இங்கே திறக்கும்",
    close: "மூடு",
    soundOn: "ஒலியை இயக்கு",
    soundOff: "ஒலியை அணை",
    tapToListen: "கேட்க அழுத்தவும்",
    photoTooBig: "புகைப்படம் மிகப் பெரியது. சிறிய புகைப்படத்தை அனுப்புங்கள்.",
    datePassed: "இந்தத் தேதி கடந்துவிட்டது. மீண்டும் பாருங்கள்",
    newPerson: "இந்த போனில் புதிய நபர்",
    newPersonAsk: "புதிய நபருக்காகப் புதிதாகத் தொடங்கவா? இந்த போனில் சேமித்த வழக்குகள் இனி இங்கே தெரியாது.",
    newPersonYes: "ஆம், புதிதாகத் தொடங்கு",
    conversation: "உரையாடல்",
    caseFile: "வழக்குக் கோப்பு",
    remove: "நீக்கு",
    syncing: "புதுப்பிக்கிறது…",
    mainNav: "முதன்மை",
    more: "மேலும்",
    remindBy: "எப்படி நினைவூட்டுவது",
  },
};

const L: Record<PhraseLang, UiLabels> = { ...BASE, ...MORE_UI };

export function ui(lang: Lang): UiLabels {
  return L[phraseLang(lang)];
}
