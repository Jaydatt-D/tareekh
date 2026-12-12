// Court names in the spoken language, for courts without hand-written local
// names: the court type ("District and Sessions Court", "Civil Judge (Junior
// Division)", "Chief Judicial Magistrate"...) is translated, the place is
// the district's local name when the record has one, and otherwise kept as
// written. A name with no known court type is left as the court wrote it.

import type { Lang, LocalNames } from "@/core/domain/types";
import { localizePlaces, tidyCaps } from "@/core/lexicon/places";

type Words = Record<Exclude<Lang, "en">, string>;

const TYPES: [RegExp, Words][] = [
  [
    /district\s*(?:and|&)\s*sessions\s*(?:court|judge)?/i,
    { hi: "जिला एवं सत्र न्यायालय", mr: "जिल्हा व सत्र न्यायालय", bn: "জেলা ও দায়রা আদালত", ta: "மாவட்ட மற்றும் அமர்வு நீதிமன்றம்", te: "జిల్లా మరియు సెషన్స్ కోర్టు", gu: "જિલ્લા અને સેશન્સ કોર્ટ", kn: "ಜಿಲ್ಲಾ ಮತ್ತು ಸತ್ರ ನ್ಯಾಯಾಲಯ", ml: "ജില്ലാ സെഷൻസ് കോടതി", pa: "ਜ਼ਿਲ੍ਹਾ ਅਤੇ ਸੈਸ਼ਨ ਅਦਾਲਤ" },
  ],
  [
    /add(?:itiona)?l\.?\s*(?:district\s*(?:and|&)\s*)?sessions\s*judge/i,
    { hi: "अपर सत्र न्यायाधीश", mr: "अतिरिक्त सत्र न्यायाधीश", bn: "অতিরিক্ত দায়রা বিচারক", ta: "கூடுதல் அமர்வு நீதிபதி", te: "అదనపు సెషన్స్ జడ్జి", gu: "એડિશનલ સેશન્સ જજ", kn: "ಹೆಚ್ಚುವರಿ ಸತ್ರ ನ್ಯಾಯಾಧೀಶರು", ml: "അഡീഷണൽ സെഷൻസ് ജഡ്ജി", pa: "ਵਧੀਕ ਸੈਸ਼ਨ ਜੱਜ" },
  ],
  [
    /sessions\s*(?:court|judge)/i,
    { hi: "सत्र न्यायालय", mr: "सत्र न्यायालय", bn: "দায়রা আদালত", ta: "அமர்வு நீதிமன்றம்", te: "సెషన్స్ కోర్టు", gu: "સેશન્સ કોર્ટ", kn: "ಸತ್ರ ನ್ಯಾಯಾಲಯ", ml: "സെഷൻസ് കോടതി", pa: "ਸੈਸ਼ਨ ਅਦਾਲਤ" },
  ],
  [
    /civil\s*judge\s*[-(,]?\s*(?:senior\s*division|sr\.?\s*div(?:ision|\.)?|s\.?\s*d\.?)\s*\)?|senior\s*civil\s*judge/i,
    { hi: "सिविल जज (सीनियर डिवीजन)", mr: "दिवाणी न्यायाधीश (वरिष्ठ स्तर)", bn: "সিভিল জজ (সিনিয়র ডিভিশন)", ta: "சிவில் நீதிபதி (மூத்த பிரிவு)", te: "సివిల్ జడ్జి (సీనియర్ డివిజన్)", gu: "સિવિલ જજ (સિનિયર ડિવિઝન)", kn: "ಸಿವಿಲ್ ನ್ಯಾಯಾಧೀಶರು (ಹಿರಿಯ ವಿಭಾಗ)", ml: "സിവിൽ ജഡ്ജി (സീനിയർ ഡിവിഷൻ)", pa: "ਸਿਵਲ ਜੱਜ (ਸੀਨੀਅਰ ਡਿਵੀਜ਼ਨ)" },
  ],
  [
    /civil\s*judge\s*[-(,]?\s*(?:junior\s*division|jr\.?\s*div(?:ision|\.)?|j\.?\s*d\.?)\s*\)?|junior\s*civil\s*judge/i,
    { hi: "सिविल जज (जूनियर डिवीजन)", mr: "दिवाणी न्यायाधीश (कनिष्ठ स्तर)", bn: "সিভিল জজ (জুনিয়র ডিভিশন)", ta: "சிவில் நீதிபதி (இளைய பிரிவு)", te: "సివిల్ జడ్జి (జూనియర్ డివిజన్)", gu: "સિવિલ જજ (જુનિયર ડિવિઝન)", kn: "ಸಿವಿಲ್ ನ್ಯಾಯಾಧೀಶರು (ಕಿರಿಯ ವಿಭಾಗ)", ml: "സിവിൽ ജഡ്ജി (ജൂനിയർ ഡിവിഷൻ)", pa: "ਸਿਵਲ ਜੱਜ (ਜੂਨੀਅਰ ਡਿਵੀਜ਼ਨ)" },
  ],
  [
    /civil\s*judge/i,
    { hi: "सिविल जज", mr: "दिवाणी न्यायाधीश", bn: "সিভিল জজ", ta: "சிவில் நீதிபதி", te: "సివిల్ జడ్జి", gu: "સિવિલ જજ", kn: "ಸಿವಿಲ್ ನ್ಯಾಯಾಧೀಶರು", ml: "സിവിൽ ജഡ്ജി", pa: "ਸਿਵਲ ਜੱਜ" },
  ],
  [
    /chief\s*judicial\s*magistrate|\bc\.?\s?j\.?\s?m\.?(?=\s|,|$)/i,
    { hi: "मुख्य न्यायिक मजिस्ट्रेट", mr: "मुख्य न्यायदंडाधिकारी", bn: "মুখ্য বিচারবিভাগীয় ম্যাজিস্ট্রেট", ta: "தலைமை நீதித்துறை நடுவர்", te: "చీఫ్ జ్యుడీషియల్ మేజిస్ట్రేట్", gu: "ચીફ જ્યુડિશિયલ મેજિસ્ટ્રેટ", kn: "ಮುಖ್ಯ ನ್ಯಾಯಿಕ ದಂಡಾಧಿಕಾರಿ", ml: "ചീഫ് ജുഡീഷ്യൽ മജിസ്ട്രേറ്റ്", pa: "ਮੁੱਖ ਨਿਆਂਇਕ ਮੈਜਿਸਟ੍ਰੇਟ" },
  ],
  [
    /judicial\s*magistrate(?:\s*first\s*class)?|\bj\.?\s?m\.?\s?f\.?\s?c\.?(?=\s|,|$)/i,
    { hi: "न्यायिक मजिस्ट्रेट", mr: "न्यायदंडाधिकारी", bn: "বিচারবিভাগীয় ম্যাজিস্ট্রেট", ta: "நீதித்துறை நடுவர்", te: "జ్యుడీషియల్ మేజిస్ట్రేట్", gu: "જ્યુડિશિયલ મેજિસ્ટ્રેટ", kn: "ನ್ಯಾಯಿಕ ದಂಡಾಧಿಕಾರಿ", ml: "ജുഡീഷ്യൽ മജിസ്ട്രേറ്റ്", pa: "ਨਿਆਂਇਕ ਮੈਜਿਸਟ੍ਰੇਟ" },
  ],
  [
    /family\s*court/i,
    { hi: "परिवार न्यायालय", mr: "कौटुंबिक न्यायालय", bn: "পারিবারিক আদালত", ta: "குடும்ப நல நீதிமன்றம்", te: "కుటుంబ న్యాయస్థానం", gu: "ફેમિલી કોર્ટ", kn: "ಕೌಟುಂಬಿಕ ನ್ಯಾಯಾಲಯ", ml: "കുടുംബ കോടതി", pa: "ਪਰਿਵਾਰਕ ਅਦਾਲਤ" },
  ],
  [
    /motor\s*accidents?\s*claims?\s*tribunal|\bm\.?a\.?c\.?t\.?(?=\s|,|$)/i,
    { hi: "मोटर दुर्घटना दावा अधिकरण", mr: "मोटार अपघात दावा न्यायाधिकरण", bn: "মোটর দুর্ঘটনা দাবি ট্রাইব্যুনাল", ta: "மோட்டார் வாகன விபத்து இழப்பீட்டுத் தீர்ப்பாயம்", te: "మోటార్ ప్రమాద క్లెయిమ్స్ ట్రిబ్యునల్", gu: "મોટર અકસ્માત દાવા ટ્રિબ્યુનલ", kn: "ಮೋಟಾರು ಅಪಘಾತ ಪರಿಹಾರ ನ್ಯಾಯಮಂಡಳಿ", ml: "മോട്ടോർ ആക്സിഡന്റ് ക്ലെയിംസ് ട്രൈബ്യൂണൽ", pa: "ਮੋਟਰ ਦੁਰਘਟਨਾ ਦਾਅਵਾ ਟ੍ਰਿਬਿਊਨਲ" },
  ],
  [
    /labou?r\s*court/i,
    { hi: "श्रम न्यायालय", mr: "कामगार न्यायालय", bn: "শ্রম আদালত", ta: "தொழிலாளர் நீதிமன்றம்", te: "కార్మిక న్యాయస్థానం", gu: "લેબર કોર્ટ", kn: "ಕಾರ್ಮಿಕ ನ್ಯಾಯಾಲಯ", ml: "ലേബർ കോടതി", pa: "ਲੇਬਰ ਅਦਾਲਤ" },
  ],
  [
    /city\s*civil\s*(?:and\s*sessions\s*)?court/i,
    { hi: "सिटी सिविल कोर्ट", mr: "शहर दिवाणी न्यायालय", bn: "নগর দেওয়ানি আদালত", ta: "நகர உரிமையியல் நீதிமன்றம்", te: "సిటీ సివిల్ కోర్టు", gu: "સિટી સિવિલ કોર્ટ", kn: "ನಗರ ಸಿವಿಲ್ ನ್ಯಾಯಾಲಯ", ml: "സിറ്റി സിവിൽ കോടതി", pa: "ਸਿਟੀ ਸਿਵਲ ਅਦਾਲਤ" },
  ],
  [
    /consumer\s*(?:disputes?\s*redressal\s*)?(?:commission|forum|court)/i,
    { hi: "उपभोक्ता आयोग", mr: "ग्राहक आयोग", bn: "ক্রেতা সুরক্ষা কমিশন", ta: "நுகர்வோர் ஆணையம்", te: "వినియోగదారుల కమిషన్", gu: "ગ્રાહક આયોગ", kn: "ಗ್ರಾಹಕ ಆಯೋಗ", ml: "ഉപഭോക്തൃ കമ്മീഷൻ", pa: "ਖਪਤਕਾਰ ਕਮਿਸ਼ਨ" },
  ],
  [
    /district\s*court/i,
    { hi: "जिला न्यायालय", mr: "जिल्हा न्यायालय", bn: "জেলা আদালত", ta: "மாவட்ட நீதிமன்றம்", te: "జిల్లా కోర్టు", gu: "જિલ્લા કોર્ટ", kn: "ಜಿಲ್ಲಾ ನ್ಯಾಯಾಲಯ", ml: "ജില്ലാ കോടതി", pa: "ਜ਼ਿਲ੍ਹਾ ਅਦਾਲਤ" },
  ],
  [
    /civil\s*court/i,
    { hi: "सिविल कोर्ट", mr: "दिवाणी न्यायालय", bn: "দেওয়ানি আদালত", ta: "உரிமையியல் நீதிமன்றம்", te: "సివిల్ కోర్టు", gu: "સિવિલ કોર્ટ", kn: "ಸಿವಿಲ್ ನ್ಯಾಯಾಲಯ", ml: "സിവിൽ കോടതി", pa: "ਸਿਵਲ ਅਦਾਲਤ" },
  ],
];

/** "-I", "No. 3", "Court 2": which of several courts of that type. Kept as written. */
const ORDINAL = /^\s*(?:[-–,]\s*)?(?:(?:court\s*)?no\.?\s*)?([IVX]{1,4}|\d{1,3})\b/i;

export type CourtPlace = { district?: string; districtLocal?: LocalNames };

/**
 * "District and Sessions Court, Pune" → "पुणे जिला एवं सत्र न्यायालय": the
 * record's own Hindi name for Pune, else the list of places (places.ts), else
 * "Pune" as written. English, or a court type not in the list: the name as
 * the court wrote it, out of capitals.
 */
export function localizeCourtName(name: string, lang: Lang, place: CourtPlace = {}): string {
  if (!name) return name;
  // English: as the court wrote it, but out of capitals ("CIVIL COURT PUNE" → "Civil Court Pune").
  if (lang === "en") return tidyCaps(name);
  for (const [re, words] of TYPES) {
    const m = re.exec(name);
    if (!m) continue;
    const typed = words[lang];
    let rest = name.slice(0, m.index) + " " + name.slice(m.index + m[0].length);
    // The number of the court ("Civil Judge (Senior Division)-I").
    let ordinal = "";
    const afterType = name.slice(m.index + m[0].length);
    const o = ORDINAL.exec(afterType);
    if (o) {
      ordinal = ` ${o[1]}`;
      rest = name.slice(0, m.index) + " " + afterType.slice(o[0].length);
    }
    rest = rest.replace(/[(),.\-–]/g, " ").replace(/\b(?:at|of|the|court|courts|complex)\b/gi, " ").replace(/\s+/g, " ").trim();
    const district = place.district?.trim();
    const sameAsDistrict = district && rest.toLowerCase() === district.toLowerCase();
    // The record's own local name for its district first, then the list of places.
    const where = sameAsDistrict ? (place.districtLocal?.[lang] ?? localizePlaces(rest, lang)) : localizePlaces(rest, lang);
    return [where, `${typed}${ordinal}`].filter(Boolean).join(" ");
  }
  return tidyCaps(name);
}
