// Names of the facts on the case page's "Why Tareekh says this" tab, and the
// sentence that explains the list, in each language.

import type { Lang } from "@/core/domain/types";
import { phraseLang } from "@/core/i18n/languages";

type Keys = "court" | "parties" | "case_type" | "next_date" | "next_purpose" | "last_date" | "last_purpose" | "stage" | "journey_step" | "disposed" | "decision_date" | "days_pending" | "hearings_count" | "judge" | "court_number" | "case_number" | "filed_on" | "advocates" | "cnr";
type FactLabels = { note: string; labels: Record<Keys, string> };

const L: Record<ReturnType<typeof phraseLang>, FactLabels> = {
  en: {
    note: "Every sentence Tareekh speaks is built from these facts in the court record. A reply that mentions any date or number not on this list is stopped before it is spoken.",
    labels: { court: "Court", parties: "Parties", case_type: "Case type", next_date: "Next hearing date", next_purpose: "Next hearing is for", last_date: "Last hearing date", last_purpose: "Last hearing was for", stage: "Stage", journey_step: "Step on the journey", disposed: "Disposed", decision_date: "Decision date", days_pending: "Days pending", hearings_count: "Hearings so far", judge: "Judge", court_number: "Court number", case_number: "Case number", filed_on: "Filed on", cnr: "CNR", advocates: "Lawyers" },
  },
  hi: {
    note: "तारीख़ जो भी बोलता है, वह कोर्ट रिकॉर्ड के इन्हीं तथ्यों से बनता है। जिस जवाब में ऐसी कोई तारीख़ या संख्या हो जो इस सूची में नहीं है, उसे बोलने से पहले ही रोक दिया जाता है।",
    labels: { court: "कोर्ट", parties: "पक्ष", case_type: "केस का प्रकार", next_date: "अगली सुनवाई की तारीख़", next_purpose: "अगली सुनवाई किस लिए", last_date: "पिछली सुनवाई की तारीख़", last_purpose: "पिछली सुनवाई किस लिए थी", stage: "चरण", journey_step: "सफ़र का पड़ाव", disposed: "निपटारा", decision_date: "फ़ैसले की तारीख़", days_pending: "कितने दिन से चल रहा है", hearings_count: "अब तक की सुनवाइयाँ", judge: "जज", court_number: "कोर्ट नंबर", case_number: "केस नंबर", filed_on: "दायर होने की तारीख़", cnr: "CNR", advocates: "वकील" },
  },
  mr: {
    note: "तारीख़ जे काही बोलते ते कोर्ट रेकॉर्डमधील याच तथ्यांवरून तयार होते. या यादीत नसलेली तारीख किंवा संख्या असलेले उत्तर बोलण्याआधीच थांबवले जाते.",
    labels: { court: "कोर्ट", parties: "पक्षकार", case_type: "केसचा प्रकार", next_date: "पुढील सुनावणीची तारीख", next_purpose: "पुढील सुनावणी कशासाठी", last_date: "मागील सुनावणीची तारीख", last_purpose: "मागील सुनावणी कशासाठी होती", stage: "टप्पा", journey_step: "प्रवासातील टप्पा", disposed: "निकाली", decision_date: "निकालाची तारीख", days_pending: "किती दिवसांपासून प्रलंबित", hearings_count: "आतापर्यंतच्या सुनावण्या", judge: "न्यायाधीश", court_number: "कोर्ट नंबर", case_number: "केस नंबर", filed_on: "दाखल झाल्याची तारीख", cnr: "CNR", advocates: "वकील" },
  },
  bn: {
    note: "তারিখ যা কিছু বলে, তা কোর্টের রেকর্ডের এই তথ্যগুলো থেকেই তৈরি। এই তালিকায় নেই এমন কোনো তারিখ বা সংখ্যা থাকলে উত্তরটি বলার আগেই আটকে দেওয়া হয়।",
    labels: { court: "কোর্ট", parties: "পক্ষ", case_type: "মামলার ধরন", next_date: "পরের শুনানির তারিখ", next_purpose: "পরের শুনানি কীসের জন্য", last_date: "আগের শুনানির তারিখ", last_purpose: "আগের শুনানি কীসের জন্য ছিল", stage: "পর্যায়", journey_step: "যাত্রার ধাপ", disposed: "নিষ্পত্তি", decision_date: "রায়ের তারিখ", days_pending: "কত দিন ধরে চলছে", hearings_count: "এ পর্যন্ত শুনানি", judge: "বিচারক", court_number: "কোর্ট নম্বর", case_number: "মামলার নম্বর", filed_on: "দায়েরের তারিখ", cnr: "CNR", advocates: "উকিল" },
  },
  ta: {
    note: "தாரீக் சொல்லும் ஒவ்வொரு வாக்கியமும் நீதிமன்றப் பதிவின் இந்த உண்மைகளிலிருந்தே உருவாகிறது. இந்தப் பட்டியலில் இல்லாத தேதி அல்லது எண் உள்ள பதில் சொல்லப்படும் முன்பே நிறுத்தப்படும்.",
    labels: { court: "நீதிமன்றம்", parties: "தரப்பினர்", case_type: "வழக்கு வகை", next_date: "அடுத்த விசாரணை தேதி", next_purpose: "அடுத்த விசாரணை எதற்காக", last_date: "கடந்த விசாரணை தேதி", last_purpose: "கடந்த விசாரணை எதற்காக", stage: "நிலை", journey_step: "பயணத்தில் படி", disposed: "முடிவு", decision_date: "தீர்ப்பு தேதி", days_pending: "நிலுவையில் உள்ள நாட்கள்", hearings_count: "இதுவரை விசாரணைகள்", judge: "நீதிபதி", court_number: "நீதிமன்ற எண்", case_number: "வழக்கு எண்", filed_on: "தாக்கல் தேதி", cnr: "CNR", advocates: "வழக்கறிஞர்கள்" },
  },
  te: {
    note: "తారీఖ్ చెప్పే ప్రతి వాక్యం కోర్టు రికార్డులోని ఈ వాస్తవాల నుంచే తయారవుతుంది. ఈ జాబితాలో లేని తేదీ లేదా సంఖ్య ఉన్న సమాధానం చెప్పకముందే ఆపివేయబడుతుంది.",
    labels: { court: "కోర్టు", parties: "పక్షాలు", case_type: "కేసు రకం", next_date: "తదుపరి విచారణ తేదీ", next_purpose: "తదుపరి విచారణ దేనికి", last_date: "గత విచారణ తేదీ", last_purpose: "గత విచారణ దేనికి", stage: "దశ", journey_step: "ప్రయాణంలో మెట్టు", disposed: "పరిష్కారం", decision_date: "తీర్పు తేదీ", days_pending: "ఎన్ని రోజులుగా పెండింగ్", hearings_count: "ఇప్పటివరకు విచారణలు", judge: "న్యాయమూర్తి", court_number: "కోర్టు నంబర్", case_number: "కేసు నంబర్", filed_on: "దాఖలు తేదీ", cnr: "CNR", advocates: "న్యాయవాదులు" },
  },
  gu: {
    note: "તારીખ જે કંઈ બોલે છે તે કોર્ટ રેકોર્ડના આ જ તથ્યોમાંથી બને છે. આ યાદીમાં ન હોય તેવી તારીખ કે સંખ્યાવાળો જવાબ બોલાય તે પહેલાં જ રોકી દેવાય છે.",
    labels: { court: "કોર્ટ", parties: "પક્ષકારો", case_type: "કેસનો પ્રકાર", next_date: "આગામી સુનાવણીની તારીખ", next_purpose: "આગામી સુનાવણી શા માટે", last_date: "છેલ્લી સુનાવણીની તારીખ", last_purpose: "છેલ્લી સુનાવણી શા માટે હતી", stage: "તબક્કો", journey_step: "સફરનો પડાવ", disposed: "નિકાલ", decision_date: "ચુકાદાની તારીખ", days_pending: "કેટલા દિવસથી બાકી", hearings_count: "અત્યાર સુધીની સુનાવણીઓ", judge: "જજ", court_number: "કોર્ટ નંબર", case_number: "કેસ નંબર", filed_on: "દાખલ તારીખ", cnr: "CNR", advocates: "વકીલ" },
  },
  kn: {
    note: "ತಾರೀಖ್ ಹೇಳುವ ಪ್ರತಿ ವಾಕ್ಯವೂ ಕೋರ್ಟ್ ದಾಖಲೆಯ ಈ ಸತ್ಯಾಂಶಗಳಿಂದಲೇ ರೂಪುಗೊಳ್ಳುತ್ತದೆ. ಈ ಪಟ್ಟಿಯಲ್ಲಿ ಇಲ್ಲದ ದಿನಾಂಕ ಅಥವಾ ಸಂಖ್ಯೆ ಇರುವ ಉತ್ತರವನ್ನು ಹೇಳುವ ಮೊದಲೇ ತಡೆಯಲಾಗುತ್ತದೆ.",
    labels: { court: "ಕೋರ್ಟ್", parties: "ಪಕ್ಷಗಳು", case_type: "ಕೇಸ್ ಪ್ರಕಾರ", next_date: "ಮುಂದಿನ ವಿಚಾರಣೆಯ ದಿನಾಂಕ", next_purpose: "ಮುಂದಿನ ವಿಚಾರಣೆ ಯಾವುದಕ್ಕೆ", last_date: "ಹಿಂದಿನ ವಿಚಾರಣೆಯ ದಿನಾಂಕ", last_purpose: "ಹಿಂದಿನ ವಿಚಾರಣೆ ಯಾವುದಕ್ಕೆ", stage: "ಹಂತ", journey_step: "ಪ್ರಯಾಣದ ಹೆಜ್ಜೆ", disposed: "ಇತ್ಯರ್ಥ", decision_date: "ತೀರ್ಪಿನ ದಿನಾಂಕ", days_pending: "ಎಷ್ಟು ದಿನಗಳಿಂದ ಬಾಕಿ", hearings_count: "ಇಲ್ಲಿಯವರೆಗಿನ ವಿಚಾರಣೆಗಳು", judge: "ನ್ಯಾಯಾಧೀಶರು", court_number: "ಕೋರ್ಟ್ ನಂಬರ್", case_number: "ಕೇಸ್ ನಂಬರ್", filed_on: "ದಾಖಲಾದ ದಿನಾಂಕ", cnr: "CNR", advocates: "ವಕೀಲರು" },
  },
  ml: {
    note: "താരീഖ് പറയുന്ന ഓരോ വാക്യവും കോടതി രേഖയിലെ ഈ വസ്തുതകളിൽ നിന്നാണ് ഉണ്ടാകുന്നത്. ഈ പട്ടികയിൽ ഇല്ലാത്ത തീയതിയോ സംഖ്യയോ ഉള്ള മറുപടി പറയുന്നതിനു മുമ്പേ തടയും.",
    labels: { court: "കോടതി", parties: "കക്ഷികൾ", case_type: "കേസിന്റെ തരം", next_date: "അടുത്ത വാദത്തിന്റെ തീയതി", next_purpose: "അടുത്ത വാദം എന്തിന്", last_date: "കഴിഞ്ഞ വാദത്തിന്റെ തീയതി", last_purpose: "കഴിഞ്ഞ വാദം എന്തിനായിരുന്നു", stage: "ഘട്ടം", journey_step: "യാത്രയിലെ പടി", disposed: "തീർപ്പ്", decision_date: "വിധിയുടെ തീയതി", days_pending: "എത്ര ദിവസമായി തീർപ്പാകാതെ", hearings_count: "ഇതുവരെയുള്ള വാദങ്ങൾ", judge: "ജഡ്ജി", court_number: "കോടതി നമ്പർ", case_number: "കേസ് നമ്പർ", filed_on: "ഫയൽ ചെയ്ത തീയതി", cnr: "CNR", advocates: "വക്കീലന്മാർ" },
  },
  pa: {
    note: "ਤਾਰੀਖ਼ ਜੋ ਵੀ ਬੋਲਦਾ ਹੈ, ਉਹ ਕੋਰਟ ਰਿਕਾਰਡ ਦੇ ਇਨ੍ਹਾਂ ਤੱਥਾਂ ਤੋਂ ਹੀ ਬਣਦਾ ਹੈ। ਇਸ ਸੂਚੀ ਵਿੱਚ ਨਾ ਹੋਣ ਵਾਲੀ ਤਾਰੀਖ਼ ਜਾਂ ਗਿਣਤੀ ਵਾਲਾ ਜਵਾਬ ਬੋਲਣ ਤੋਂ ਪਹਿਲਾਂ ਹੀ ਰੋਕ ਦਿੱਤਾ ਜਾਂਦਾ ਹੈ।",
    labels: { court: "ਕੋਰਟ", parties: "ਧਿਰਾਂ", case_type: "ਕੇਸ ਦੀ ਕਿਸਮ", next_date: "ਅਗਲੀ ਸੁਣਵਾਈ ਦੀ ਤਾਰੀਖ਼", next_purpose: "ਅਗਲੀ ਸੁਣਵਾਈ ਕਿਸ ਲਈ", last_date: "ਪਿਛਲੀ ਸੁਣਵਾਈ ਦੀ ਤਾਰੀਖ਼", last_purpose: "ਪਿਛਲੀ ਸੁਣਵਾਈ ਕਿਸ ਲਈ ਸੀ", stage: "ਪੜਾਅ", journey_step: "ਸਫ਼ਰ ਦਾ ਪੜਾਅ", disposed: "ਨਿਪਟਾਰਾ", decision_date: "ਫ਼ੈਸਲੇ ਦੀ ਤਾਰੀਖ਼", days_pending: "ਕਿੰਨੇ ਦਿਨਾਂ ਤੋਂ ਬਕਾਇਆ", hearings_count: "ਹੁਣ ਤੱਕ ਦੀਆਂ ਸੁਣਵਾਈਆਂ", judge: "ਜੱਜ", court_number: "ਕੋਰਟ ਨੰਬਰ", case_number: "ਕੇਸ ਨੰਬਰ", filed_on: "ਦਾਇਰ ਹੋਣ ਦੀ ਤਾਰੀਖ਼", cnr: "CNR", advocates: "ਵਕੀਲ" },
  },
};

export function factLabels(lang: Lang): { note: string; label: (key: string) => string } {
  const t = L[phraseLang(lang)];
  return { note: t.note, label: (key) => (t.labels as Record<string, string>)[key] ?? L.en.labels[key as Keys] ?? key };
}
