// Everything Tareekh says, hand-written in five languages so the full flow
// works without any LLM. Sentences are short and spoken-style: they are read
// aloud to people who may not read at all.

import type { BaseLang, Lang, PhraseLang } from "@/core/domain/types";
import { MORE_PHRASES } from "@/core/i18n/phrases-more";
import { phraseLang } from "@/core/i18n/languages";

export type Phrases = {
  greet: string;
  help: string;
  confirm: (petitioner: string, respondent: string, court: string) => string;
  confirmCourt: (court: string) => string;
  choice: (options: string[]) => string;
  retry: string;
  retryPhoto: string;
  notFound: string;
  notFoundCnr: (cnr: string) => string;
  assistOffer: string;
  assistQueued: string;
  partialCnr: string;
  blurry: string;
  no: string;
  advice: string;
  legalHelp: string;
  askPhone: string;
  badPhone: string;
  remindSet: (date: string) => string;
  remindNoDate: string;
  reminderMsg: (court: string, date: string, purpose: string) => string;
  updateMsg: (court: string, change: string) => string;
  outdated: string;
  photoKeyNotSet: string;
  photoFailed: string;
  /** Too many new photos from one person or network this hour. */
  photoLimit: string;
  /** After an answer on the web: offer the reminder out loud. */
  remindOffer: string;
  /** On the web, linked to Telegram: reminders would go to the chat. */
  remindOfferTelegram: string;
  /** Reminders come on Telegram, and this phone isn't linked yet: the link is shown under this. */
  connectTelegram: string;
  /** On Telegram, for a family member: reminders come to this chat (no phone numbers). */
  familyOnTelegram: string;
  /** Linking the app and the Telegram chat. */
  linkConfirm: string;
  linked: string;
  linkFinishInApp: string;
  linkDeclined: string;
  linkHere: (url: string) => string;
  unlinked: string;
  codeBad: string;
  /** "My old cases". */
  historyList: (n: number) => string;
  historyEmpty: string;
  /** A case kept from a paper or a description, not (yet) in the court records. */
  savedFromPaper: (details: string) => string;
  savedFromWords: (details: string) => string;
  savedRecap: (details: string) => string;
  notCheckedYet: string;
  remindDeclined: string;
  /** "Stop reminders": done, or there were none. */
  remindStopped: string;
  noReminders: string;
  /** "Change the language" without saying which: ask. */
  askLanguage: string;
  /** The model heard "stop reminders": ask first; or they said no. */
  stopConfirm: string;
  stopKept: string;
  /** Two reads of a photo differed: ask for a clearer one. */
  photoUnsure: string;
  /** A photo read only once: check the numbers. */
  photoCheckNumbers: string;
  /** A number for reminders, read back before it is used. */
  phoneReadBack: (number: string) => string;
  /** "No" to the case found on a photographed paper: ask for its CNR. */
  noPhoto: string;
  needsCheck: string;
  next: (date: string, court: string) => string;
  last: (date: string, what: string) => string;
  nextWhat: (what: string) => string;
  disposed: (date: string) => string;
  noNextDate: string;
  journey: (step: number, total: number, name: string) => string;
  journeyDone: string;
  meaning: (name: string, means: string) => string;
  noCaseYet: string;
  nothingToRepeat: string;
  rateLimited: string;
  error: string;
  sttFailed: string;
  /** "today", "tomorrow", "in 3 days"... */
  rel: { today: string; tomorrow: string; dayAfter: string; inDays: (n: number) => string; daysAgo: (n: number) => string };
  askFamilyPhone: string;
  familySet: (date: string) => string;
  /** A reminder sent to a family member: names the case, since it is not theirs. */
  familyReminderMsg: (caseTitle: string, court: string, date: string, purpose: string) => string;
  versus: string;
  or: string;
};

const BASE: Record<BaseLang, Phrases> = {
  hi: {
    greet: "नमस्ते, मैं तारीख़ हूँ। अपने केस के बारे में बोलिए, या कोर्ट के काग़ज़ की फ़ोटो भेजिए।",
    help: "आप बोल सकते हैं: किसके बीच केस है और किस कोर्ट में, या काग़ज़ पर लिखा CNR नंबर। मैं अगली तारीख़ और पिछली बार क्या हुआ, बताऊँगा।",
    confirm: (p, r, c) => `आपने कहा: ${p} बनाम ${r}, ${c}। सही है?`,
    confirmCourt: (c) => `यह नंबर ${c} का है। सही है?`,
    choice: (o) => `${o.join(" या ")}?`,
    retry: "आवाज़ साफ़ नहीं आई, थोड़ा पास आकर दोबारा बोलिए।",
    retryPhoto: "आवाज़ अब भी साफ़ नहीं है। आप कोर्ट के काग़ज़ की फ़ोटो भी भेज सकते हैं।",
    notFound: "यह केस नहीं मिला। दोनों पक्षों के नाम और कोर्ट बोलिए, या काग़ज़ पर लिखा CNR नंबर।",
    notFoundCnr: (c) => `CNR ${c} का कोई केस नहीं मिला। नंबर एक बार फिर धीरे-धीरे बोलिए।`,
    assistOffer: "क्या मैं आपका केस ढूँढने के लिए किसी सहायक से संपर्क करवाऊँ?",
    assistQueued: "ठीक है। हमारे सहायक आपका केस ढूँढकर आपको बताएँगे।",
    partialCnr: "CNR नंबर पूरा नहीं आया। बाक़ी हिस्सा धीरे-धीरे बोलिए।",
    blurry: "फ़ोटो साफ़ नहीं है, रोशनी में दोबारा खींचिए।",
    no: "ठीक है, केस के बारे में दोबारा बोलिए।",
    advice: "मैं क़ानूनी सलाह नहीं दे सकता, लेकिन मुफ़्त सरकारी क़ानूनी मदद दिला सकता हूँ। जोड़ूँ?",
    legalHelp: "मुफ़्त क़ानूनी मदद के लिए 15100 पर कॉल कीजिए। यह विधिक सेवा प्राधिकरण की हेल्पलाइन है। आप अपने ज़िले के विधिक सेवा प्राधिकरण या टेली-लॉ से भी बात कर सकते हैं।",
    askPhone: "रिमाइंडर के लिए अपना दस अंक का मोबाइल नंबर बोलिए।",
    badPhone: "नंबर पूरा नहीं आया। दस अंक का मोबाइल नंबर दोबारा बोलिए।",
    remindSet: (d) => `ठीक है। ${d} की तारीख़ से दो दिन पहले सुबह आपको याद दिलाएँगे।`,
    remindNoDate: "अभी अगली तारीख़ तय नहीं है। तारीख़ आते ही आपको बता देंगे।",
    reminderMsg: (c, d, p) => `याद दिला रहे हैं: ${d} को ${c} में आपके केस की तारीख़ है। उस दिन ${p}।`,
    updateMsg: (c, w) => `${c} में आपके केस में बदलाव हुआ है: ${w}`,
    outdated: "कोर्ट की वेबसाइट अभी नहीं खुल रही, यह जानकारी पुरानी हो सकती है।",
    photoKeyNotSet: "फ़ोटो पढ़ने की सुविधा अभी चालू नहीं है (key not set)। कृपया केस के बारे में बोलिए।",
    photoFailed: "अभी फ़ोटो पढ़ी नहीं जा सकी। थोड़ी देर में फिर कोशिश कीजिए, या केस के बारे में बोलिए।",
    photoLimit: "थोड़े समय में बहुत सारी फ़ोटो आ गईं। एक घंटे बाद फिर भेजिए, या केस के बारे में बोलिए।",
    remindOffer: "क्या तारीख़ से दो दिन पहले याद दिला दूँ? हाँ बोलिए, या कुछ और पूछिए।",
    savedFromPaper: (d) => `यह केस अभी कोर्ट के रिकॉर्ड में नहीं मिला, इसलिए आपके काग़ज़ से सहेज लिया: ${d}.`,
    savedFromWords: (d) => `यह केस अभी कोर्ट के रिकॉर्ड में नहीं मिला, इसलिए जैसा आपने बताया वैसा सहेज लिया: ${d}.`,
    savedRecap: (d) => `आपके सहेजे केस से: ${d}.`,
    notCheckedYet: "यह अभी कोर्ट से जाँचा नहीं गया है।",
    linkConfirm: "क्या यह चैट आपके ब्राउज़र में खुले Tareekh ऐप से जोड़ दूँ? हाँ तभी दबाइए जब लिंक आपने ख़ुद खोला हो।",
    historyList: (n) => `आपने ये केस पूछे थे (${n}). केस: एक चुनिए।`,
    historyEmpty: "अभी तक आपने कोई केस नहीं पूछा। पक्षों के नाम, CNR या कोर्ट के कागज़ की फ़ोटो भेजिए।",
    remindOfferTelegram: "क्या तारीख़ से दो दिन पहले आपके Telegram पर याद दिला दूँ? हाँ बोलिए, या कुछ और पूछिए।",
    connectTelegram: "रिमाइंडर Telegram पर आते हैं। नीचे Telegram से जोड़िए, फिर मुझसे दोबारा याद दिलाने को कहिए।",
    familyOnTelegram: "रिमाइंडर इसी Telegram चैट पर आते हैं। आप इन्हें परिवार को आगे भेज सकते हैं, या वे अपने Telegram पर Tareekh खोलकर यही केस जोड़ लें।",
    linked: "Tareekh ऐप से जुड़ गया ✓ अब ऐप और यहाँ एक ही बातचीत चलेगी।",
    linkFinishInApp: "बस एक क़दम: अब Tareekh ऐप में हाँ दबाइए, तभी जुड़ाव पूरा होगा।",
    linkDeclined: "ऐप में मना किया गया, इसलिए यह चैट नहीं जुड़ी।",
    linkHere: (url) => `यह लिंक खोलिए, ऐप इसी बातचीत से जुड़ जाएगा (10 मिनट तक):\n${url}`,
    unlinked: "ऐप से जुड़ाव हटा दिया। यह चैट अब अलग चलेगी।",
    codeBad: "यह कोड काम नहीं किया। ऐप में नया कोड बनाइए।",
    remindDeclined: "ठीक है। केस के बारे में कुछ और पूछना हो तो पूछिए।",
    remindStopped: "ठीक है। अब आपको याद नहीं दिलाएँगे। फिर से चाहिए तो बोलिए: याद दिलाना।",
    noReminders: "अभी आपके लिए कोई याद-दिहानी लगी नहीं है।",
    askLanguage: "किस भाषा में बात करूँ? भाषा का नाम बोलिए, जैसे हिंदी, तमिल या English।",
    stopConfirm: "क्या आपके सारे रिमाइंडर बंद कर दूँ? हाँ या ना बोलिए।",
    stopKept: "ठीक है, आपके रिमाइंडर चालू रहेंगे।",
    photoUnsure: "इस काग़ज़ के कुछ अंक या शब्द साफ़ नहीं पढ़े गए, इसलिए अंदाज़ा नहीं लगाऊँगा। कृपया अच्छी रोशनी में, सीधे और पास से फ़ोटो भेजिए।",
    photoCheckNumbers: "कृपया रकम और तारीख़ें अपने काग़ज़ से एक बार मिला लें।",
    phoneReadBack: (n) => `रिमाइंडर इस नंबर पर जाएँगे: ${n}। सही है? हाँ या ना बोलिए।`,
    noPhoto: "ठीक है। कागज़ पर छपा CNR नंबर पढ़कर बताइए। इसमें 16 अक्षर और अंक होते हैं।",
    needsCheck: "कोई बात अलग लगे तो अपने कोर्ट नोटिस या कोर्ट ऑफ़िस से मिला लें।",
    next: (d, c) => `आपकी अगली तारीख़ ${d} है, ${c} में।`,
    last: (d, w) => `पिछली बार ${d} को ${w}।`,
    nextWhat: (w) => `अगली बार ${w}।`,
    disposed: (d) => `आपका केस ${d} को निपट गया है।`,
    noNextDate: "अभी अगली तारीख़ तय नहीं हुई है।",
    journey: (s, t, n) => `आपका केस ${t} में से ${s}वें पड़ाव पर है: ${n}।`,
    journeyDone: "आपका केस अपने आख़िरी पड़ाव तक पहुँच चुका है।",
    meaning: (n, m) => `${n}: ${m}`,
    noCaseYet: "पहले अपने केस के बारे में बताइए, फिर मैं यह बता पाऊँगा।",
    nothingToRepeat: "अभी दोहराने के लिए कुछ नहीं है। अपने केस के बारे में बोलिए।",
    rateLimited: "बहुत जल्दी-जल्दी सवाल आ रहे हैं। एक मिनट रुककर फिर बोलिए।",
    error: "कुछ गड़बड़ हो गई। कृपया दोबारा कोशिश कीजिए।",
    sttFailed: "आवाज़ समझ नहीं आई। कृपया दोबारा बोलिए।",
    rel: { today: "आज", tomorrow: "कल", dayAfter: "परसों", inDays: (n) => `${n} दिन बाद`, daysAgo: (n) => `${n} दिन पहले` },
    askFamilyPhone: "परिवार के जिस सदस्य को याद दिलाना है, उनका दस अंकों का मोबाइल नंबर बोलिए।",
    familySet: (d) => `ठीक है। ${d} की तारीख़ से दो दिन पहले आपके परिवार के सदस्य को भी याद दिलाएँगे।`,
    familyReminderMsg: (t, c, d, p) => `${t} वाले केस की याद: ${d} को ${c} में सुनवाई है। उस दिन ${p}।`,
    versus: "बनाम",
    or: "या",
  },
  en: {
    greet: "Hello, I'm Tareekh. Tell me about your case, or send a photo of your court paper.",
    help: "You can say who the case is between and which court, or the CNR number printed on your court paper. I'll tell you the next date and what happened last time.",
    confirm: (p, r, c) => `You said: ${p} versus ${r}, ${c}. Is that right?`,
    confirmCourt: (c) => `This number is from ${c}. Is that right?`,
    choice: (o) => `${o.join(" or ")}?`,
    retry: "I couldn't hear clearly. Please come a little closer and say it again.",
    retryPhoto: "It's still not clear. You can also send a photo of your court paper.",
    notFound: "I couldn't find this case. Please say both party names and the court, or the CNR number on your court paper.",
    notFoundCnr: (c) => `No case found for CNR ${c}. Please say the number again, slowly.`,
    assistOffer: "Shall I ask a helper to find your case for you?",
    assistQueued: "Okay. A helper will find your case and get back to you.",
    partialCnr: "The CNR number was incomplete. Please say the rest of it slowly.",
    blurry: "The photo isn't clear. Please take it again in good light.",
    no: "Okay, please tell me about your case again.",
    advice: "I can't give legal advice, but I can connect you to free government legal help. Shall I?",
    legalHelp: "For free legal help, call 15100. This is the Legal Services Authority helpline. You can also visit your District Legal Services Authority, or use Tele-Law.",
    askPhone: "For a reminder, please say your ten-digit mobile number.",
    badPhone: "The number was incomplete. Please say your ten-digit mobile number again.",
    remindSet: (d) => `Done. I will remind you in the morning, two days before ${d}.`,
    remindNoDate: "The next date is not fixed yet. I'll tell you as soon as it is.",
    reminderMsg: (c, d, p) => `Reminder: your case is listed on ${d} at ${c}. On that day, ${p}.`,
    updateMsg: (c, w) => `There is an update in your case at ${c}: ${w}`,
    outdated: "The court website is not responding right now, so this may be out of date.",
    photoKeyNotSet: "Photo reading is not switched on yet (key not set). Please tell me about your case.",
    photoFailed: "I couldn't read the photo just now. Please try again in a moment, or tell me about your case.",
    photoLimit: "Too many photos in a short time. Please send it again in an hour, or tell me about your case.",
    remindOffer: "Shall I remind you two days before the date? Say yes, or ask something else.",
    savedFromPaper: (d) => `I couldn't find this case in the court records yet, so I've saved it from your paper: ${d}.`,
    savedFromWords: (d) => `I couldn't find this case in the court records yet, so I've saved it as you told me: ${d}.`,
    savedRecap: (d) => `From your saved cases: ${d}.`,
    notCheckedYet: "It isn't checked with the court yet.",
    linkConfirm: "Link this chat to the Tareekh app open in your browser? Tap yes only if you opened the link yourself.",
    historyList: (n) => `Cases you asked about (${n}). Pick one.`,
    historyEmpty: "You haven't asked about a case yet. Send the party names, the CNR, or a photo of a court paper.",
    remindOfferTelegram: "Shall I remind you on Telegram two days before the date? Say yes, or ask something else.",
    connectTelegram: "Reminders come on Telegram. Connect Telegram below, then ask me again to remind you.",
    familyOnTelegram: "Reminders come to this Telegram chat. You can forward them to your family, or they can open Tareekh on their own Telegram and add this case.",
    linked: "Linked to the Tareekh app ✓ The app and this chat are now one conversation.",
    linkFinishInApp: "Almost done: now tap Yes in the Tareekh app to finish linking.",
    linkDeclined: "The app said no, so this chat was not linked.",
    linkHere: (url) => `Open this link and the app joins this conversation (works for 10 minutes):\n${url}`,
    unlinked: "Unlinked from the app. This chat now runs on its own.",
    codeBad: "That code didn't work. Make a new one in the app.",
    remindDeclined: "Okay. Ask me anything else about your case.",
    remindStopped: "Done. I won't send you any more reminders. Say \"remind me\" if you want them again.",
    noReminders: "You don't have any reminders set right now.",
    askLanguage: "Which language should I speak? Say its name, like Hindi, Tamil or English.",
    stopConfirm: "Shall I stop all your reminders? Say yes or no.",
    stopKept: "Okay, your reminders stay on.",
    photoUnsure: "Some numbers or words on this paper did not read clearly, so I won't guess. Please send a closer, straight photo in good light.",
    photoCheckNumbers: "Please check the amounts and dates against your paper.",
    phoneReadBack: (n) => `Reminders will go to ${n}. Is that right? Say yes or no.`,
    noPhoto: "Okay. Please read out the CNR number printed on the paper. It has 16 letters and numbers.",
    needsCheck: "If anything looks different, check your court notice or the court office.",
    next: (d, c) => `Your next date is ${d}, at ${c}.`,
    last: (d, w) => `Last time, on ${d}, ${w}.`,
    nextWhat: (w) => `Next time, ${w}.`,
    disposed: (d) => `Your case was disposed of on ${d}.`,
    noNextDate: "The next date has not been fixed yet.",
    journey: (s, t, n) => `Your case is at step ${s} of ${t}: ${n}.`,
    journeyDone: "Your case has reached its final step.",
    meaning: (n, m) => `${n}: ${m}`,
    noCaseYet: "First tell me about your case, then I can answer that.",
    nothingToRepeat: "There's nothing to repeat yet. Tell me about your case.",
    rateLimited: "That's a lot of questions at once. Please wait a minute and try again.",
    error: "Something went wrong. Please try again.",
    sttFailed: "I couldn't understand the recording. Please say it again.",
    rel: { today: "today", tomorrow: "tomorrow", dayAfter: "the day after tomorrow", inDays: (n) => `in ${n} days`, daysAgo: (n) => `${n} days ago` },
    askFamilyPhone: "Tell me your family member's 10-digit mobile number.",
    familySet: (d) => `Done. Your family member will also be reminded two days before ${d}.`,
    familyReminderMsg: (t, c, d, p) => `Reminder for the case ${t}: the hearing is on ${d} at ${c}. That day, ${p}.`,
    versus: "versus",
    or: "or",
  },
  mr: {
    greet: "नमस्कार, मी तारीख. तुमच्या केसबद्दल बोला, किंवा कोर्टाच्या कागदाचा फोटो पाठवा.",
    help: "केस कोणामध्ये आहे आणि कोणत्या कोर्टात, किंवा कागदावरचा CNR नंबर सांगा. मी पुढची तारीख आणि मागच्या वेळी काय झाले ते सांगेन.",
    confirm: (p, r, c) => `तुम्ही म्हणालात: ${p} विरुद्ध ${r}, ${c}. बरोबर आहे का?`,
    confirmCourt: (c) => `हा नंबर ${c} चा आहे. बरोबर आहे का?`,
    choice: (o) => `${o.join(" की ")}?`,
    retry: "आवाज स्पष्ट आला नाही, थोडं जवळ येऊन पुन्हा बोला.",
    retryPhoto: "आवाज अजूनही स्पष्ट नाही. तुम्ही कोर्टाच्या कागदाचा फोटोही पाठवू शकता.",
    notFound: "ही केस सापडली नाही. दोन्ही पक्षांची नावे आणि कोर्ट सांगा, किंवा कागदावरचा CNR नंबर.",
    notFoundCnr: (c) => `CNR ${c} ची केस सापडली नाही. नंबर पुन्हा हळू सांगा.`,
    assistOffer: "तुमची केस शोधण्यासाठी मी एखाद्या मदतनिसाला सांगू का?",
    assistQueued: "ठीक आहे. आमचे मदतनीस तुमची केस शोधून तुम्हाला कळवतील.",
    partialCnr: "CNR नंबर पूर्ण आला नाही. उरलेला भाग पुन्हा हळू सांगा.",
    blurry: "फोटो स्पष्ट नाही, उजेडात पुन्हा काढा.",
    no: "ठीक आहे, केसबद्दल पुन्हा बोला.",
    advice: "मी कायदेशीर सल्ला देऊ शकत नाही, पण मोफत सरकारी कायदेशीर मदत मिळवून देऊ शकतो. जोडू का?",
    legalHelp: "मोफत कायदेशीर मदतीसाठी 15100 वर फोन करा. ही विधी सेवा प्राधिकरणाची हेल्पलाइन आहे. तुम्ही जिल्हा विधी सेवा प्राधिकरण किंवा टेली-लॉशीही बोलू शकता.",
    askPhone: "रिमाइंडरसाठी तुमचा दहा अंकी मोबाइल नंबर सांगा.",
    badPhone: "नंबर पूर्ण आला नाही. दहा अंकी मोबाइल नंबर पुन्हा सांगा.",
    remindSet: (d) => `ठीक आहे. ${d} च्या दोन दिवस आधी सकाळी आठवण करून देऊ.`,
    remindNoDate: "पुढची तारीख अजून ठरलेली नाही. ठरताच कळवू.",
    reminderMsg: (c, d, p) => `आठवण: ${d} रोजी ${c} मध्ये तुमच्या केसची तारीख आहे. त्या दिवशी ${p}.`,
    updateMsg: (c, w) => `${c} मधील तुमच्या केसमध्ये बदल झाला आहे: ${w}`,
    outdated: "कोर्टाची वेबसाइट सध्या उघडत नाही, ही माहिती जुनी असू शकते.",
    photoKeyNotSet: "फोटो वाचण्याची सुविधा अजून चालू नाही (key not set). कृपया केसबद्दल बोला.",
    photoFailed: "आत्ता फोटो वाचता आला नाही. थोड्या वेळाने पुन्हा प्रयत्न करा, किंवा केसबद्दल बोला.",
    photoLimit: "थोड्या वेळात खूप फोटो आले. एका तासाने पुन्हा पाठवा, किंवा केसबद्दल बोला.",
    remindOffer: "तारखेच्या दोन दिवस आधी आठवण करून देऊ का? हो म्हणा, किंवा दुसरे काही विचारा.",
    savedFromPaper: (d) => `हा केस अजून कोर्टाच्या नोंदीत सापडला नाही, म्हणून तुमच्या कागदावरून जतन केला: ${d}.`,
    savedFromWords: (d) => `हा केस अजून कोर्टाच्या नोंदीत सापडला नाही, म्हणून तुम्ही सांगितल्याप्रमाणे जतन केला: ${d}.`,
    savedRecap: (d) => `तुमच्या जतन केलेल्या केसमधून: ${d}.`,
    notCheckedYet: "हे अजून कोर्टाकडून तपासलेले नाही.",
    linkConfirm: "हे चॅट तुमच्या ब्राउझरमधील Tareekh ॲपशी जोडू का? लिंक तुम्ही स्वतः उघडली असेल तरच हो दाबा.",
    historyList: (n) => `तुम्ही विचारलेले केस (${n}). एक निवडा.`,
    historyEmpty: "तुम्ही अजून कोणताही केस विचारलेला नाही. पक्षांची नावे, CNR किंवा कोर्टाच्या कागदाचा फोटो पाठवा.",
    remindOfferTelegram: "तारखेच्या दोन दिवस आधी तुमच्या Telegram वर आठवण करून देऊ का? हो म्हणा, किंवा दुसरे काही विचारा.",
    connectTelegram: "आठवणी Telegram वर येतात. खाली Telegram जोडा, मग मला पुन्हा आठवण करून द्यायला सांगा.",
    familyOnTelegram: "आठवणी याच Telegram चॅटवर येतात. तुम्ही त्या कुटुंबाला पुढे पाठवू शकता, किंवा ते त्यांच्या Telegram वर Tareekh उघडून हा केस जोडू शकतात.",
    linked: "Tareekh ॲपशी जोडले ✓ आता ॲप आणि हे चॅट एकच संवाद आहे.",
    linkFinishInApp: "जवळजवळ झाले: आता Tareekh ॲपमध्ये हो दाबा, मगच जोडणी पूर्ण होईल.",
    linkDeclined: "ॲपमध्ये नकार दिला, म्हणून हे चॅट जोडले नाही.",
    linkHere: (url) => `ही लिंक उघडा, ॲप याच संवादाशी जोडले जाईल (10 मिनिटे चालेल):\n${url}`,
    unlinked: "ॲपशी जोडणी काढली. हे चॅट आता वेगळे चालेल.",
    codeBad: "हा कोड चालला नाही. ॲपमध्ये नवीन कोड बनवा.",
    remindDeclined: "ठीक आहे. केसबद्दल आणखी काही विचारायचे असेल तर विचारा.",
    remindStopped: "ठीक आहे. आता आठवण करून देणार नाही. पुन्हा हवी असल्यास म्हणा: आठवण करून दे.",
    noReminders: "सध्या तुमच्यासाठी कोणतीही आठवण लावलेली नाही.",
    askLanguage: "कोणत्या भाषेत बोलू? भाषेचे नाव सांगा, जसे मराठी, हिंदी किंवा English.",
    stopConfirm: "तुमच्या सगळ्या आठवणी बंद करू का? हो किंवा नाही म्हणा.",
    stopKept: "ठीक आहे, तुमच्या आठवणी चालू राहतील.",
    photoUnsure: "या कागदावरील काही आकडे किंवा शब्द स्पष्ट वाचता आले नाहीत, म्हणून अंदाज लावणार नाही. कृपया चांगल्या उजेडात, सरळ आणि जवळून फोटो पाठवा.",
    photoCheckNumbers: "कृपया रक्कम आणि तारखा तुमच्या कागदाशी एकदा जुळवून पहा.",
    phoneReadBack: (n) => `आठवण या नंबरवर जाईल: ${n}. बरोबर आहे का? हो किंवा नाही म्हणा.`,
    noPhoto: "ठीक आहे. कागदावर छापलेला CNR नंबर वाचून सांगा. त्यात 16 अक्षरे आणि अंक असतात.",
    needsCheck: "काही वेगळं वाटलं तर कोर्ट नोटीस किंवा कोर्ट ऑफिसमध्ये खात्री करा.",
    next: (d, c) => `तुमची पुढची तारीख ${d} आहे, ${c} मध्ये.`,
    last: (d, w) => `मागच्या वेळी ${d} रोजी ${w}.`,
    nextWhat: (w) => `पुढच्या वेळी ${w}.`,
    disposed: (d) => `तुमची केस ${d} रोजी निकाली निघाली आहे.`,
    noNextDate: "पुढची तारीख अजून ठरलेली नाही.",
    journey: (s, t, n) => `तुमची केस ${t} पैकी ${s}व्या टप्प्यावर आहे: ${n}.`,
    journeyDone: "तुमची केस शेवटच्या टप्प्यावर पोहोचली आहे.",
    meaning: (n, m) => `${n}: ${m}`,
    noCaseYet: "आधी तुमच्या केसबद्दल सांगा, मग मी हे सांगू शकेन.",
    nothingToRepeat: "अजून पुन्हा सांगण्यासारखे काही नाही. तुमच्या केसबद्दल बोला.",
    rateLimited: "खूप पटापट प्रश्न येत आहेत. एक मिनिट थांबून पुन्हा बोला.",
    error: "काहीतरी चुकले. कृपया पुन्हा प्रयत्न करा.",
    sttFailed: "आवाज समजला नाही. कृपया पुन्हा बोला.",
    rel: { today: "आज", tomorrow: "उद्या", dayAfter: "परवा", inDays: (n) => `${n} दिवसांनी`, daysAgo: (n) => `${n} दिवसांपूर्वी` },
    askFamilyPhone: "कुटुंबातील ज्या व्यक्तीला आठवण करून द्यायची आहे, त्यांचा दहा अंकी मोबाइल नंबर सांगा.",
    familySet: (d) => `ठीक आहे. ${d} च्या दोन दिवस आधी तुमच्या कुटुंबातील व्यक्तीलाही आठवण करून देऊ.`,
    familyReminderMsg: (t, c, d, p) => `${t} या केसची आठवण: ${d} रोजी ${c} मध्ये सुनावणी आहे. त्या दिवशी ${p}.`,
    versus: "विरुद्ध",
    or: "की",
  },
  bn: {
    greet: "নমস্কার, আমি তারিখ। আপনার মামলার কথা বলুন, অথবা কোর্টের কাগজের ছবি পাঠান।",
    help: "মামলা কার সঙ্গে আর কোন কোর্টে, বা কাগজে লেখা CNR নম্বর বলুন। আমি পরের তারিখ আর গতবার কী হয়েছিল বলব।",
    confirm: (p, r, c) => `আপনি বললেন: ${p} বনাম ${r}, ${c}। ঠিক আছে?`,
    confirmCourt: (c) => `এই নম্বরটি ${c}-এর। ঠিক আছে?`,
    choice: (o) => `${o.join(" না ")}?`,
    retry: "আওয়াজ পরিষ্কার আসেনি, একটু কাছে এসে আবার বলুন।",
    retryPhoto: "আওয়াজ এখনও পরিষ্কার নয়। আপনি কোর্টের কাগজের ছবিও পাঠাতে পারেন।",
    notFound: "এই মামলাটি পাওয়া যায়নি। দুই পক্ষের নাম আর কোর্ট বলুন, বা কাগজে লেখা CNR নম্বর।",
    notFoundCnr: (c) => `CNR ${c}-এর কোনো মামলা পাওয়া যায়নি। নম্বরটি আবার ধীরে বলুন।`,
    assistOffer: "আপনার মামলা খুঁজে দিতে কোনো সাহায্যকারীকে বলব?",
    assistQueued: "ঠিক আছে। আমাদের সাহায্যকারী আপনার মামলা খুঁজে আপনাকে জানাবেন।",
    partialCnr: "CNR নম্বর পুরো আসেনি। বাকি অংশটা আবার ধীরে বলুন।",
    blurry: "ছবি পরিষ্কার নয়, আলোতে আবার তুলুন।",
    no: "ঠিক আছে, মামলার কথা আবার বলুন।",
    advice: "আমি আইনি পরামর্শ দিতে পারি না, কিন্তু বিনামূল্যে সরকারি আইনি সাহায্যের সঙ্গে যোগাযোগ করিয়ে দিতে পারি। করিয়ে দেব?",
    legalHelp: "বিনামূল্যে আইনি সাহায্যের জন্য 15100 নম্বরে ফোন করুন। এটি আইনি পরিষেবা কর্তৃপক্ষের হেল্পলাইন। আপনি জেলা আইনি পরিষেবা কর্তৃপক্ষ বা টেলি-ল-এর সঙ্গেও কথা বলতে পারেন।",
    askPhone: "রিমাইন্ডারের জন্য আপনার দশ সংখ্যার মোবাইল নম্বর বলুন।",
    badPhone: "নম্বর পুরো আসেনি। দশ সংখ্যার মোবাইল নম্বর আবার বলুন।",
    remindSet: (d) => `ঠিক আছে। ${d} তারিখের দুই দিন আগে সকালে মনে করিয়ে দেব।`,
    remindNoDate: "পরের তারিখ এখনও ঠিক হয়নি। ঠিক হলেই জানাব।",
    reminderMsg: (c, d, p) => `মনে করিয়ে দিচ্ছি: ${d} তারিখে ${c}-এ আপনার মামলার তারিখ আছে। সেদিন ${p}।`,
    updateMsg: (c, w) => `${c}-এ আপনার মামলায় পরিবর্তন হয়েছে: ${w}`,
    outdated: "কোর্টের ওয়েবসাইট এখন খুলছে না, এই তথ্য পুরনো হতে পারে।",
    photoKeyNotSet: "ছবি পড়ার সুবিধা এখনও চালু নেই (key not set)। দয়া করে মামলার কথা বলুন।",
    photoFailed: "এখন ছবিটি পড়া গেল না। একটু পরে আবার চেষ্টা করুন, অথবা মামলার কথা বলুন।",
    photoLimit: "অল্প সময়ে অনেক ছবি এসেছে। এক ঘণ্টা পরে আবার পাঠান, অথবা মামলার কথা বলুন।",
    remindOffer: "তারিখের দুদিন আগে মনে করিয়ে দেব? হ্যাঁ বলুন, অথবা অন্য কিছু জিজ্ঞেস করুন।",
    savedFromPaper: (d) => `মামলাটি এখনও আদালতের রেকর্ডে পাইনি, তাই আপনার কাগজ থেকে রেখে দিলাম: ${d}.`,
    savedFromWords: (d) => `মামলাটি এখনও আদালতের রেকর্ডে পাইনি, তাই আপনি যেমন বললেন তেমন রেখে দিলাম: ${d}.`,
    savedRecap: (d) => `আপনার রাখা মামলা থেকে: ${d}.`,
    notCheckedYet: "এটি এখনও আদালতের সঙ্গে মেলানো হয়নি।",
    linkConfirm: "এই চ্যাটটি আপনার ব্রাউজারে খোলা Tareekh অ্যাপের সঙ্গে যুক্ত করব? লিংকটি নিজে খুলে থাকলে তবেই হ্যাঁ চাপুন।",
    historyList: (n) => `আপনি যে মামলাগুলি জিজ্ঞেস করেছিলেন (${n}). একটি বেছে নিন।`,
    historyEmpty: "আপনি এখনও কোনো মামলা জিজ্ঞেস করেননি। পক্ষদের নাম, CNR বা আদালতের কাগজের ছবি পাঠান।",
    remindOfferTelegram: "তারিখের দুদিন আগে আপনার Telegram-এ মনে করিয়ে দেব? হ্যাঁ বলুন, অথবা অন্য কিছু জিজ্ঞেস করুন।",
    connectTelegram: "রিমাইন্ডার Telegram-এ আসে। নিচে Telegram যুক্ত করুন, তারপর আবার মনে করিয়ে দিতে বলুন।",
    familyOnTelegram: "রিমাইন্ডার এই Telegram চ্যাটেই আসে। আপনি পরিবারকে ফরওয়ার্ড করতে পারেন, বা তাঁরা নিজের Telegram-এ Tareekh খুলে এই মামলা যোগ করতে পারেন।",
    linked: "Tareekh অ্যাপের সঙ্গে যুক্ত হল ✓ এখন অ্যাপ আর এই চ্যাট একই কথোপকথন।",
    linkFinishInApp: "প্রায় হয়ে গেছে: এবার Tareekh অ্যাপে হ্যাঁ চাপুন, তবেই যুক্ত হবে।",
    linkDeclined: "অ্যাপে না বলা হয়েছে, তাই এই চ্যাট যুক্ত হয়নি।",
    linkHere: (url) => `এই লিংকটি খুলুন, অ্যাপ এই কথোপকথনে যুক্ত হবে (১০ মিনিট চলবে):\n${url}`,
    unlinked: "অ্যাপ থেকে আলাদা করা হল। এই চ্যাট এখন আলাদা চলবে।",
    codeBad: "কোডটি কাজ করেনি। অ্যাপে নতুন কোড বানান।",
    remindDeclined: "ঠিক আছে। মামলা নিয়ে আর কিছু জানতে চাইলে জিজ্ঞেস করুন।",
    remindStopped: "ঠিক আছে। আর মনে করিয়ে দেব না। আবার চাইলে বলুন: মনে করিয়ে দিও।",
    noReminders: "এখন আপনার জন্য কোনো রিমাইন্ডার চালু নেই।",
    askLanguage: "কোন ভাষায় কথা বলব? ভাষার নাম বলুন, যেমন বাংলা, হিন্দি বা English।",
    stopConfirm: "আপনার সব রিমাইন্ডার বন্ধ করে দেব? হ্যাঁ বা না বলুন।",
    stopKept: "ঠিক আছে, আপনার রিমাইন্ডার চালু থাকবে।",
    photoUnsure: "এই কাগজের কিছু সংখ্যা বা শব্দ পরিষ্কার পড়া যায়নি, তাই আন্দাজ করব না। ভালো আলোয়, সোজা করে কাছ থেকে ছবি পাঠান।",
    photoCheckNumbers: "টাকার অঙ্ক আর তারিখগুলো আপনার কাগজের সঙ্গে একবার মিলিয়ে নিন।",
    phoneReadBack: (n) => `রিমাইন্ডার এই নম্বরে যাবে: ${n}। ঠিক আছে? হ্যাঁ বা না বলুন।`,
    noPhoto: "ঠিক আছে। কাগজে ছাপা CNR নম্বরটি পড়ে বলুন। এতে 16টি অক্ষর ও সংখ্যা থাকে।",
    needsCheck: "কিছু আলাদা মনে হলে কোর্টের নোটিস বা কোর্ট অফিসে মিলিয়ে নিন।",
    next: (d, c) => `আপনার পরের তারিখ ${d}, ${c}-এ।`,
    last: (d, w) => `গতবার ${d} তারিখে ${w}।`,
    nextWhat: (w) => `পরের বার ${w}।`,
    disposed: (d) => `আপনার মামলা ${d} তারিখে নিষ্পত্তি হয়ে গেছে।`,
    noNextDate: "পরের তারিখ এখনও ঠিক হয়নি।",
    journey: (s, t, n) => `আপনার মামলা ${t}টি ধাপের ${s} নম্বর ধাপে আছে: ${n}।`,
    journeyDone: "আপনার মামলা শেষ ধাপে পৌঁছে গেছে।",
    meaning: (n, m) => `${n}: ${m}`,
    noCaseYet: "আগে আপনার মামলার কথা বলুন, তারপর আমি এটা বলতে পারব।",
    nothingToRepeat: "এখনও আবার বলার মতো কিছু নেই। আপনার মামলার কথা বলুন।",
    rateLimited: "খুব তাড়াতাড়ি প্রশ্ন আসছে। এক মিনিট থেমে আবার বলুন।",
    error: "কিছু একটা গোলমাল হয়েছে। আবার চেষ্টা করুন।",
    sttFailed: "আওয়াজ বোঝা যায়নি। আবার বলুন।",
    rel: { today: "আজ", tomorrow: "আগামীকাল", dayAfter: "পরশু", inDays: (n) => `${n} দিন পরে`, daysAgo: (n) => `${n} দিন আগে` },
    askFamilyPhone: "পরিবারের যাঁকে মনে করিয়ে দিতে হবে, তাঁর দশ সংখ্যার মোবাইল নম্বর বলুন।",
    familySet: (d) => `ঠিক আছে। ${d} তারিখের দুই দিন আগে আপনার পরিবারের সদস্যকেও মনে করিয়ে দেব।`,
    familyReminderMsg: (t, c, d, p) => `${t} মামলার কথা মনে করিয়ে দিচ্ছি: ${d} তারিখে ${c}-এ শুনানি আছে। সেদিন ${p}।`,
    versus: "বনাম",
    or: "না",
  },
  ta: {
    greet: "வணக்கம், நான் தாரீக். உங்கள் வழக்கைப் பற்றிச் சொல்லுங்கள், அல்லது நீதிமன்ற காகிதத்தின் புகைப்படத்தை அனுப்புங்கள்.",
    help: "வழக்கு யாருக்கும் யாருக்கும், எந்த நீதிமன்றம் என்று சொல்லுங்கள், அல்லது காகிதத்தில் உள்ள CNR எண்ணைச் சொல்லுங்கள். அடுத்த தேதியும் கடந்த முறை என்ன நடந்தது என்றும் சொல்வேன்.",
    confirm: (p, r, c) => `நீங்கள் சொன்னது: ${p} எதிர் ${r}, ${c}. சரியா?`,
    confirmCourt: (c) => `இந்த எண் ${c}-க்கு உரியது. சரியா?`,
    choice: (o) => `${o.join(" அல்லது ")}?`,
    retry: "குரல் தெளிவாக இல்லை, கொஞ்சம் அருகில் வந்து மீண்டும் சொல்லுங்கள்.",
    retryPhoto: "குரல் இன்னும் தெளிவாக இல்லை. நீதிமன்ற காகிதத்தின் புகைப்படத்தையும் அனுப்பலாம்.",
    notFound: "இந்த வழக்கு கிடைக்கவில்லை. இரு தரப்பு பெயர்களையும் நீதிமன்றத்தையும் சொல்லுங்கள், அல்லது CNR எண்ணைச் சொல்லுங்கள்.",
    notFoundCnr: (c) => `CNR ${c} எண்ணுக்கு வழக்கு கிடைக்கவில்லை. எண்ணை மீண்டும் மெதுவாகச் சொல்லுங்கள்.`,
    assistOffer: "உங்கள் வழக்கைக் கண்டுபிடிக்க ஒரு உதவியாளரிடம் சொல்லட்டுமா?",
    assistQueued: "சரி. எங்கள் உதவியாளர் உங்கள் வழக்கைக் கண்டுபிடித்து உங்களுக்குத் தெரிவிப்பார்.",
    partialCnr: "CNR எண் முழுமையாக வரவில்லை. மீதிப் பகுதியை மெதுவாக மீண்டும் சொல்லுங்கள்.",
    blurry: "புகைப்படம் தெளிவாக இல்லை, வெளிச்சத்தில் மீண்டும் எடுங்கள்.",
    no: "சரி, வழக்கைப் பற்றி மீண்டும் சொல்லுங்கள்.",
    advice: "என்னால் சட்ட ஆலோசனை தர முடியாது, ஆனால் இலவச அரசு சட்ட உதவியுடன் இணைக்க முடியும். இணைக்கட்டுமா?",
    legalHelp: "இலவச சட்ட உதவிக்கு 15100 என்ற எண்ணை அழையுங்கள். இது சட்டப் பணிகள் ஆணையத்தின் உதவி எண். மாவட்ட சட்டப் பணிகள் ஆணையம் அல்லது டெலி-லா சேவையையும் அணுகலாம்.",
    askPhone: "நினைவூட்டலுக்கு உங்கள் பத்து இலக்க மொபைல் எண்ணைச் சொல்லுங்கள்.",
    badPhone: "எண் முழுமையாக வரவில்லை. பத்து இலக்க மொபைல் எண்ணை மீண்டும் சொல்லுங்கள்.",
    remindSet: (d) => `சரி. ${d} தேதிக்கு இரண்டு நாள் முன்பு காலையில் நினைவூட்டுவோம்.`,
    remindNoDate: "அடுத்த தேதி இன்னும் முடிவாகவில்லை. முடிவானதும் சொல்வோம்.",
    reminderMsg: (c, d, p) => `நினைவூட்டல்: ${d} அன்று ${c}-இல் உங்கள் வழக்கு விசாரணை உள்ளது. அன்று ${p}.`,
    updateMsg: (c, w) => `${c}-இல் உங்கள் வழக்கில் மாற்றம்: ${w}`,
    outdated: "நீதிமன்ற இணையதளம் இப்போது திறக்கவில்லை, இந்தத் தகவல் பழையதாக இருக்கலாம்.",
    photoKeyNotSet: "புகைப்படம் படிக்கும் வசதி இன்னும் இயக்கப்படவில்லை (key not set). வழக்கைப் பற்றிச் சொல்லுங்கள்.",
    photoFailed: "இப்போது புகைப்படத்தைப் படிக்க முடியவில்லை. சிறிது நேரத்தில் மீண்டும் முயலுங்கள், அல்லது வழக்கைப் பற்றிச் சொல்லுங்கள்.",
    photoLimit: "குறுகிய நேரத்தில் நிறைய புகைப்படங்கள் வந்துவிட்டன. ஒரு மணி நேரம் கழித்து மீண்டும் அனுப்புங்கள், அல்லது வழக்கைப் பற்றிச் சொல்லுங்கள்.",
    remindOffer: "தேதிக்கு இரண்டு நாள் முன்பு நினைவூட்டட்டுமா? ஆம் என்று சொல்லுங்கள், அல்லது வேறு ஏதாவது கேளுங்கள்.",
    savedFromPaper: (d) => `இந்த வழக்கு இன்னும் நீதிமன்றப் பதிவுகளில் கிடைக்கவில்லை, எனவே உங்கள் காகிதத்திலிருந்து சேமித்தேன்: ${d}.`,
    savedFromWords: (d) => `இந்த வழக்கு இன்னும் நீதிமன்றப் பதிவுகளில் கிடைக்கவில்லை, எனவே நீங்கள் சொன்னபடி சேமித்தேன்: ${d}.`,
    savedRecap: (d) => `நீங்கள் சேமித்த வழக்குகளிலிருந்து: ${d}.`,
    notCheckedYet: "இது இன்னும் நீதிமன்றத்துடன் சரிபார்க்கப்படவில்லை.",
    linkConfirm: "இந்த அரட்டையை உங்கள் உலாவியில் திறந்துள்ள Tareekh செயலியுடன் இணைக்கட்டுமா? இணைப்பை நீங்களே திறந்திருந்தால் மட்டும் ஆம் அழுத்துங்கள்.",
    historyList: (n) => `நீங்கள் கேட்ட வழக்குகள் (${n}). ஒன்றைத் தேர்ந்தெடுங்கள்.`,
    historyEmpty: "நீங்கள் இன்னும் எந்த வழக்கையும் கேட்கவில்லை. தரப்பினர் பெயர்கள், CNR அல்லது நீதிமன்றக் காகிதத்தின் புகைப்படத்தை அனுப்புங்கள்.",
    remindOfferTelegram: "தேதிக்கு இரண்டு நாள் முன்பு உங்கள் Telegram-இல் நினைவூட்டட்டுமா? ஆம் என்று சொல்லுங்கள், அல்லது வேறு ஏதாவது கேளுங்கள்.",
    connectTelegram: "நினைவூட்டல்கள் Telegram-இல் வரும். கீழே Telegram-ஐ இணைத்து, பிறகு மீண்டும் நினைவூட்டச் சொல்லுங்கள்.",
    familyOnTelegram: "நினைவூட்டல்கள் இந்த Telegram உரையாடலுக்கே வரும். அவற்றை குடும்பத்தினருக்கு அனுப்பலாம், அல்லது அவர்கள் தங்கள் Telegram-இல் Tareekh-ஐத் திறந்து இந்த வழக்கைச் சேர்க்கலாம்.",
    linked: "Tareekh செயலியுடன் இணைந்தது ✓ இனி செயலியும் இந்த அரட்டையும் ஒரே உரையாடல்.",
    linkFinishInApp: "கிட்டத்தட்ட முடிந்தது: இணைப்பை முடிக்க இப்போது Tareekh செயலியில் ஆம் அழுத்துங்கள்.",
    linkDeclined: "செயலியில் வேண்டாம் என்று சொல்லப்பட்டது, அதனால் இந்த அரட்டை இணைக்கப்படவில்லை.",
    linkHere: (url) => `இந்த இணைப்பைத் திறந்தால் செயலி இந்த உரையாடலில் சேரும் (10 நிமிடம் வேலை செய்யும்):\n${url}`,
    unlinked: "செயலியிலிருந்து பிரிக்கப்பட்டது. இந்த அரட்டை இனி தனியாக இயங்கும்.",
    codeBad: "அந்தக் குறியீடு வேலை செய்யவில்லை. செயலியில் புதியது உருவாக்குங்கள்.",
    remindDeclined: "சரி. வழக்கைப் பற்றி வேறு ஏதாவது கேட்கலாம்.",
    remindStopped: "சரி. இனி நினைவூட்ட மாட்டோம். மீண்டும் வேண்டுமென்றால் சொல்லுங்கள்: நினைவூட்டு.",
    noReminders: "இப்போது உங்களுக்கு எந்த நினைவூட்டலும் அமைக்கப்படவில்லை.",
    askLanguage: "எந்த மொழியில் பேசட்டும்? மொழியின் பெயரைச் சொல்லுங்கள், தமிழ், ஹிந்தி அல்லது English போல.",
    stopConfirm: "உங்கள் எல்லா நினைவூட்டல்களையும் நிறுத்தட்டுமா? ஆம் அல்லது இல்லை என்று சொல்லுங்கள்.",
    stopKept: "சரி, உங்கள் நினைவூட்டல்கள் தொடரும்.",
    photoUnsure: "இந்தத் தாளில் சில எண்கள் அல்லது சொற்கள் தெளிவாகப் படிக்க முடியவில்லை, அதனால் ஊகிக்க மாட்டேன். நல்ல வெளிச்சத்தில், நேராக, அருகில் இருந்து புகைப்படம் அனுப்புங்கள்.",
    photoCheckNumbers: "தொகைகளையும் தேதிகளையும் உங்கள் தாளுடன் ஒருமுறை சரிபாருங்கள்.",
    phoneReadBack: (n) => `நினைவூட்டல்கள் இந்த எண்ணுக்குச் செல்லும்: ${n}. சரியா? ஆம் அல்லது இல்லை என்று சொல்லுங்கள்.`,
    noPhoto: "சரி. காகிதத்தில் அச்சிடப்பட்ட CNR எண்ணைப் படித்துச் சொல்லுங்கள். அதில் 16 எழுத்துகளும் எண்களும் இருக்கும்.",
    needsCheck: "ஏதாவது வேறுபாடு தெரிந்தால் நீதிமன்ற அறிவிப்பு அல்லது நீதிமன்ற அலுவலகத்தில் சரிபார்க்கவும்.",
    next: (d, c) => `உங்கள் அடுத்த விசாரணை தேதி ${d}, ${c}-இல்.`,
    last: (d, w) => `கடந்த முறை ${d} அன்று ${w}.`,
    nextWhat: (w) => `அடுத்த முறை ${w}.`,
    disposed: (d) => `உங்கள் வழக்கு ${d} அன்று முடிந்துவிட்டது.`,
    noNextDate: "அடுத்த தேதி இன்னும் முடிவாகவில்லை.",
    journey: (s, t, n) => `உங்கள் வழக்கு ${t} கட்டங்களில் ${s}-வது கட்டத்தில் உள்ளது: ${n}.`,
    journeyDone: "உங்கள் வழக்கு கடைசிக் கட்டத்தை அடைந்துவிட்டது.",
    meaning: (n, m) => `${n}: ${m}`,
    noCaseYet: "முதலில் உங்கள் வழக்கைப் பற்றிச் சொல்லுங்கள், பிறகு இதைச் சொல்ல முடியும்.",
    nothingToRepeat: "இன்னும் மீண்டும் சொல்ல எதுவும் இல்லை. உங்கள் வழக்கைப் பற்றிச் சொல்லுங்கள்.",
    rateLimited: "மிக வேகமாகக் கேள்விகள் வருகின்றன. ஒரு நிமிடம் காத்திருந்து மீண்டும் சொல்லுங்கள்.",
    error: "ஏதோ தவறு நடந்தது. மீண்டும் முயற்சிக்கவும்.",
    sttFailed: "குரல் புரியவில்லை. மீண்டும் சொல்லுங்கள்.",
    rel: { today: "இன்று", tomorrow: "நாளை", dayAfter: "நாளை மறுநாள்", inDays: (n) => `${n} நாட்களில்`, daysAgo: (n) => `${n} நாட்களுக்கு முன்` },
    askFamilyPhone: "நினைவூட்ட வேண்டிய குடும்ப உறுப்பினரின் பத்து இலக்க மொபைல் எண்ணைச் சொல்லுங்கள்.",
    familySet: (d) => `சரி. ${d} தேதிக்கு இரண்டு நாள் முன் உங்கள் குடும்ப உறுப்பினருக்கும் நினைவூட்டுவோம்.`,
    familyReminderMsg: (t, c, d, p) => `${t} வழக்கு நினைவூட்டல்: ${d} அன்று ${c} இல் விசாரணை உள்ளது. அன்று ${p}.`,
    versus: "எதிர்",
    or: "அல்லது",
  },
};

const PH: Record<PhraseLang, Phrases> = { ...BASE, ...MORE_PHRASES };

export function phrases(lang: Lang): Phrases {
  return PH[phraseLang(lang)];
}

export function phrasesFor(lang: PhraseLang): Phrases {
  return PH[lang];
}
