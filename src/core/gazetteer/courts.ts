// The court gazetteer. A CNR starts with a state code and an establishment
// code ("BRPT01…" = Bihar, Patna, court establishment 01). Decoding that
// prefix lets Tareekh read a CNR back as a court name a person recognises
// ("Patna civil court") before any lookup happens, and lets it match a
// spoken court name ("Patna wala civil court") to a CNR prefix.
//
// The state table is complete. The establishment table holds the courts in
// the demo dataset; in production it is loaded from the eCourts establishment
// master and grows with every resolved conversation.

import type { LocalNames } from "@/core/domain/types";

export const STATES: Record<string, { name: string; local?: LocalNames }> = {
  AN: { name: "Andaman and Nicobar Islands" },
  AP: { name: "Andhra Pradesh", local: { te: "ఆంధ్రప్రదేశ్" } },
  AR: { name: "Arunachal Pradesh" },
  AS: { name: "Assam", local: { bn: "আসাম" } },
  BR: { name: "Bihar", local: { hi: "बिहार", bn: "বিহার" } },
  CH: { name: "Chandigarh" },
  CG: { name: "Chhattisgarh", local: { hi: "छत्तीसगढ़" } },
  DL: { name: "Delhi", local: { hi: "दिल्ली" } },
  DN: { name: "Dadra and Nagar Haveli and Daman and Diu" },
  GA: { name: "Goa" },
  GJ: { name: "Gujarat", local: { gu: "ગુજરાત", hi: "गुजरात" } },
  HP: { name: "Himachal Pradesh", local: { hi: "हिमाचल प्रदेश" } },
  HR: { name: "Haryana", local: { hi: "हरियाणा" } },
  JH: { name: "Jharkhand", local: { hi: "झारखंड" } },
  JK: { name: "Jammu and Kashmir" },
  KA: { name: "Karnataka", local: { kn: "ಕರ್ನಾಟಕ" } },
  KL: { name: "Kerala", local: { ml: "കേരളം" } },
  LA: { name: "Ladakh" },
  LD: { name: "Lakshadweep" },
  MH: { name: "Maharashtra", local: { mr: "महाराष्ट्र", hi: "महाराष्ट्र" } },
  ML: { name: "Meghalaya" },
  MN: { name: "Manipur" },
  MP: { name: "Madhya Pradesh", local: { hi: "मध्य प्रदेश" } },
  MZ: { name: "Mizoram" },
  NL: { name: "Nagaland" },
  OD: { name: "Odisha" },
  OR: { name: "Odisha" },
  PB: { name: "Punjab", local: { pa: "ਪੰਜਾਬ", hi: "पंजाब" } },
  PY: { name: "Puducherry", local: { ta: "புதுச்சேரி" } },
  RJ: { name: "Rajasthan", local: { hi: "राजस्थान" } },
  SK: { name: "Sikkim" },
  TN: { name: "Tamil Nadu", local: { ta: "தமிழ்நாடு" } },
  TR: { name: "Tripura", local: { bn: "ত্রিপুরা" } },
  TS: { name: "Telangana", local: { te: "తెలంగాణ" } },
  TG: { name: "Telangana", local: { te: "తెలంగాణ" } },
  UK: { name: "Uttarakhand", local: { hi: "उत्तराखंड" } },
  UP: { name: "Uttar Pradesh", local: { hi: "उत्तर प्रदेश" } },
  WB: { name: "West Bengal", local: { bn: "পশ্চিমবঙ্গ" } },
};

export type Establishment = {
  /** First six characters of the CNR: state + district + court code. */
  prefix: string;
  name: string;
  district: string;
  local: LocalNames;
  districtLocal: LocalNames;
};

export const ESTABLISHMENTS: Establishment[] = [
  {
    prefix: "BRPT01",
    name: "Civil Court, Patna",
    district: "Patna",
    local: { hi: "पटना सिविल कोर्ट", en: "Patna civil court", bn: "পাটনা দেওয়ানি আদালত", mr: "पटना दिवाणी न्यायालय", ta: "பாட்னா சிவில் நீதிமன்றம்" },
    districtLocal: { hi: "पटना", en: "Patna", bn: "পাটনা", mr: "पटना", ta: "பாட்னா" },
  },
  {
    prefix: "BRPU02",
    name: "Family Court, Purnia",
    district: "Purnia",
    local: { hi: "पूर्णिया फ़ैमिली कोर्ट", en: "Purnia family court", bn: "পূর্ণিয়া পারিবারিক আদালত", mr: "पूर्णिया कौटुंबिक न्यायालय", ta: "பூர்ணியா குடும்ப நீதிமன்றம்" },
    districtLocal: { hi: "पूर्णिया", en: "Purnia", bn: "পূর্ণিয়া", mr: "पूर्णिया", ta: "பூர்ணியா" },
  },
  {
    prefix: "MHPU03",
    name: "JMFC Court, Pune",
    district: "Pune",
    local: { mr: "पुणे न्यायालय", hi: "पुणे मजिस्ट्रेट कोर्ट", en: "Pune magistrate court", bn: "পুনে ম্যাজিস্ট্রেট আদালত", ta: "புனே மாஜிஸ்திரேட் நீதிமன்றம்" },
    districtLocal: { mr: "पुणे", hi: "पुणे", en: "Pune", bn: "পুনে", ta: "புனே" },
  },
  {
    prefix: "TNCH01",
    name: "City Civil Court, Chennai",
    district: "Chennai",
    local: { ta: "சென்னை நீதிமன்றம்", en: "Chennai city civil court", hi: "चेन्नई सिविल कोर्ट", bn: "চেন্নাই দেওয়ানি আদালত", mr: "चेन्नई दिवाणी न्यायालय" },
    districtLocal: { ta: "சென்னை", en: "Chennai", hi: "चेन्नई", bn: "চেন্নাই", mr: "चेन्नई" },
  },
  {
    prefix: "WBKO01",
    name: "City Civil Court, Kolkata",
    district: "Kolkata",
    local: { bn: "কলকাতা দেওয়ানি আদালত", en: "Kolkata city civil court", hi: "कोलकाता सिविल कोर्ट", mr: "कोलकाता दिवाणी न्यायालय", ta: "கொல்கத்தா சிவில் நீதிமன்றம்" },
    districtLocal: { bn: "কলকাতা", en: "Kolkata", hi: "कोलकाता", mr: "कोलकाता", ta: "கொல்கத்தா" },
  },
  {
    prefix: "UPLK02",
    name: "Motor Accident Claims Tribunal, Lucknow",
    district: "Lucknow",
    local: { hi: "लखनऊ मोटर दुर्घटना दावा अधिकरण", en: "Lucknow accident claims tribunal", bn: "লখনউ দুর্ঘটনা দাবি ট্রাইব্যুনাল", mr: "लखनऊ अपघात दावा न्यायाधिकरण", ta: "லக்னோ விபத்து இழப்பீட்டு தீர்ப்பாயம்" },
    districtLocal: { hi: "लखनऊ", en: "Lucknow", bn: "লখনউ", mr: "लखनऊ", ta: "லக்னோ" },
  },
  {
    prefix: "RJJP04",
    name: "Additional Chief Judicial Magistrate, Jaipur",
    district: "Jaipur",
    local: { hi: "जयपुर मजिस्ट्रेट कोर्ट", en: "Jaipur magistrate court", bn: "জয়পুর ম্যাজিস্ট্রেট আদালত", mr: "जयपूर दंडाधिकारी न्यायालय", ta: "ஜெய்ப்பூர் மாஜிஸ்திரேட் நீதிமன்றம்" },
    districtLocal: { hi: "जयपुर", en: "Jaipur", bn: "জয়পুর", mr: "जयपूर", ta: "ஜெய்ப்பூர்" },
  },
  {
    prefix: "DLND01",
    name: "District Court, New Delhi (Patiala House)",
    district: "New Delhi",
    local: { hi: "नई दिल्ली ज़िला अदालत", en: "New Delhi district court", bn: "নয়াদিল্লি জেলা আদালত", mr: "नवी दिल्ली जिल्हा न्यायालय", ta: "புது தில்லி மாவட்ட நீதிமன்றம்" },
    districtLocal: { hi: "नई दिल्ली", en: "New Delhi", bn: "নয়াদিল্লি", mr: "नवी दिल्ली", ta: "புது தில்லி" },
  },
  {
    prefix: "TSHY01",
    name: "City Civil Court, Hyderabad",
    district: "Hyderabad",
    local: { te: "హైదరాబాద్ సిటీ సివిల్ కోర్టు", en: "Hyderabad city civil court", hi: "हैदराबाद सिविल कोर्ट" },
    districtLocal: { te: "హైదరాబాద్", en: "Hyderabad", hi: "हैदराबाद" },
  },
  {
    prefix: "GJAH02",
    name: "Metropolitan Magistrate Court, Ahmedabad",
    district: "Ahmedabad",
    local: { gu: "અમદાવાદ મેટ્રોપોલિટન મેજિસ્ટ્રેટ કોર્ટ", en: "Ahmedabad magistrate court", hi: "अहमदाबाद मजिस्ट्रेट कोर्ट" },
    districtLocal: { gu: "અમદાવાદ", en: "Ahmedabad", hi: "अहमदाबाद" },
  },
  {
    prefix: "KABN01",
    name: "City Civil Court, Bengaluru",
    district: "Bengaluru",
    local: { kn: "ಬೆಂಗಳೂರು ನಗರ ಸಿವಿಲ್ ಕೋರ್ಟ್", en: "Bengaluru city civil court", hi: "बेंगलुरु सिविल कोर्ट" },
    districtLocal: { kn: "ಬೆಂಗಳೂರು", en: "Bengaluru", hi: "बेंगलुरु" },
  },
  {
    prefix: "KLER03",
    name: "Family Court, Ernakulam",
    district: "Ernakulam",
    local: { ml: "എറണാകുളം കുടുംബ കോടതി", en: "Ernakulam family court", hi: "एर्णाकुलम फ़ैमिली कोर्ट" },
    districtLocal: { ml: "എറണാകുളം", en: "Ernakulam", hi: "एर्णाकुलम" },
  },
  {
    prefix: "PBLD01",
    name: "Judicial Magistrate Court, Ludhiana",
    district: "Ludhiana",
    local: { pa: "ਲੁਧਿਆਣਾ ਮੈਜਿਸਟ੍ਰੇਟ ਕੋਰਟ", en: "Ludhiana magistrate court", hi: "लुधियाना मजिस्ट्रेट कोर्ट" },
    districtLocal: { pa: "ਲੁਧਿਆਣਾ", en: "Ludhiana", hi: "लुधियाना" },
  },
];

export function establishmentFor(cnr: string): Establishment | undefined {
  const prefix = cnr.slice(0, 6).toUpperCase();
  return ESTABLISHMENTS.find((e) => e.prefix === prefix);
}
