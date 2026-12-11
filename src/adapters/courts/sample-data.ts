// Thirteen FICTIONAL sample cases across 12 states and territories, used when no live court-data adapter is
// configured. People, numbers and orders are invented; the shape follows an
// eCourts case-status page, and hearing purposes are written in real court
// shorthand ("For W.S.", "P.E.", "S/R awaited") so the Legal Lexicon is
// exercised exactly as it would be on live data.
//
// Dates are offsets from today, so the demo never goes stale: the Patna case
// is always two days away, which makes its reminder due right now.

import type { CaseFamily, CaseRecord, Lang, LocalNames } from "@/core/domain/types";
import { classifyPurpose } from "@/core/lexicon/stages";
import { establishmentFor } from "@/core/gazetteer/courts";
import { addDays, todayIst } from "@/core/speech/format";

type Seed = {
  cnr: string;
  caseType: string;
  family: CaseFamily;
  caseNumber: string;
  state: string;
  judge: string;
  filed: number;
  petitioner: { name: string; local: LocalNames; advocate?: string };
  respondent: { name: string; local: LocalNames; advocate?: string };
  acts?: { act: string; section?: string }[];
  hearings: { at: number; purpose: string; business: string }[];
  next?: { at: number; purpose: string; item?: number };
  room?: string;
  disposed?: { at: number; nature: string };
  order?: { at: number; text: string };
  aliases: string[];
};

const SEEDS: Seed[] = [
  {
    cnr: "BRPT010012342023",
    caseType: "Title Suit",
    family: "civil",
    caseNumber: "T.S. 1234/2023",
    state: "Bihar",
    judge: "Civil Judge (Senior Division)-I",
    room: "4",
    filed: -700,
    petitioner: { name: "Ram Prasad", advocate: "Sanjay Kumar Sinha", local: { hi: "राम प्रसाद", en: "Ram Prasad", bn: "রাম প্রসাদ", mr: "राम प्रसाद", ta: "ராம் பிரசாத்" } },
    respondent: { name: "Shyam Lal", advocate: "Anita Kumari", local: { hi: "श्याम लाल", en: "Shyam Lal", bn: "শ্যাম লাল", mr: "श्याम लाल", ta: "ஷியாம் லால்" } },
    acts: [{ act: "Code of Civil Procedure", section: "Order XXXIX Rules 1 & 2" }],
    hearings: [
      { at: -130, purpose: "S/R awaited", business: "Summons issued to defendant. Service report awaited." },
      { at: -88, purpose: "Appearance", business: "Defendant appeared through counsel. Vakalatnama filed." },
      { at: -46, purpose: "For W.S.", business: "Written statement not filed. Last opportunity granted to defendant." },
      { at: -12, purpose: "For W.S. and reply to I.A.", business: "Defendant sought time to file written statement and reply to injunction petition. Allowed on cost of Rs. 500." },
    ],
    next: { at: 2, purpose: "For W.S.", item: 23 },
    order: {
      at: -12,
      text: "Heard. Learned counsel for the defendant prays for time to file written statement and reply to the petition under Order XXXIX Rules 1 and 2 CPC. Time allowed subject to cost of Rs. 500/- payable to the plaintiff. Status quo regarding the suit land to be maintained by both parties till the next date.",
    },
    aliases: ["zameen", "jameen", "ज़मीन", "जमीन", "land", "khet", "खेत"],
  },
  {
    cnr: "BRPU020045672022",
    caseType: "Maintenance Case (Sec. 144 BNSS)",
    family: "family",
    caseNumber: "M.C. 4567/2022",
    state: "Bihar",
    judge: "Principal Judge, Family Court",
    filed: -900,
    petitioner: { name: "Sita Devi", advocate: "Rekha Jha", local: { hi: "सीता देवी", en: "Sita Devi", bn: "সীতা দেবী", mr: "सीता देवी", ta: "சீதா தேவி" } },
    respondent: { name: "Mohan Yadav", local: { hi: "मोहन यादव", en: "Mohan Yadav", bn: "মোহন যাদব", mr: "मोहन यादव", ta: "மோகன் யாதவ்" } },
    hearings: [
      { at: -75, purpose: "Mediation", business: "Referred to mediation centre. Mediation failed." },
      { at: -40, purpose: "P.E.", business: "Evidence of petitioner (PW-1) recorded. Cross-examination deferred." },
      { at: -9, purpose: "Cross-examination of PW-1", business: "Cross-examination of PW-1 concluded. Petitioner's evidence closed." },
    ],
    next: { at: 16, purpose: "Respondent's evidence" },
    order: {
      at: -9,
      text: "Cross-examination of PW-1 concluded. Petitioner's evidence closed. Respondent is directed to produce his witnesses on the next date. Interim maintenance of Rs. 4,000/- per month as earlier ordered to continue.",
    },
    aliases: ["kharcha", "kharcha pani", "maintenance", "गुज़ारा", "गुजारा", "खर्चा", "भत्ता", "purnea"],
  },
  {
    cnr: "MHPU030078902024",
    caseType: "Summary Criminal Case (Sec. 138 N.I. Act)",
    family: "cheque",
    caseNumber: "S.C.C. 7890/2024",
    state: "Maharashtra",
    judge: "Judicial Magistrate First Class, Court No. 3",
    room: "3",
    filed: -400,
    petitioner: { name: "Sunita Pawar", local: { mr: "सुनीता पवार", hi: "सुनीता पवार", en: "Sunita Pawar", bn: "সুনীতা পাওয়ার", ta: "சுனிதா பவார்" } },
    respondent: { name: "Ganesh Shinde", local: { mr: "गणेश शिंदे", hi: "गणेश शिंदे", en: "Ganesh Shinde", bn: "গণেশ শিন্ডে", ta: "கணேஷ் ஷிண்டே" } },
    acts: [{ act: "Negotiable Instruments Act", section: "138" }],
    hearings: [
      { at: -60, purpose: "Appearance of accused", business: "Accused appeared. Bail bond furnished." },
      { at: -30, purpose: "Plea u/s 251", business: "Substance of accusation explained. Accused pleaded not guilty." },
      { at: -6, purpose: "Adjourned - P.O. on leave", business: "Presiding officer on leave. Adjourned." },
    ],
    next: { at: 9, purpose: "C.E.", item: 8 },
    order: {
      at: -30,
      text: "Accused present with counsel. Particulars of offence under Section 138 of the Negotiable Instruments Act explained to the accused, who pleaded not guilty and claimed trial. Complainant to lead evidence on affidavit on the next date.",
    },
    aliases: ["cheque", "check", "chek", "चेक", "धनादेश", "bounce"],
  },
  {
    cnr: "TNCH010023452021",
    caseType: "Original Suit",
    family: "civil",
    caseNumber: "O.S. 2345/2021",
    state: "Tamil Nadu",
    judge: "IV Assistant Judge, City Civil Court",
    room: "4",
    filed: -1100,
    petitioner: { name: "Murugan", local: { ta: "முருகன்", en: "Murugan", hi: "मुरुगन", bn: "মুরুগান", mr: "मुरुगन" } },
    respondent: { name: "Selvi", local: { ta: "செல்வி", en: "Selvi", hi: "सेल्वी", bn: "সেলভি", mr: "सेल्वी" } },
    hearings: [
      { at: -120, purpose: "Issues", business: "Issues framed." },
      { at: -70, purpose: "P.W.1 chief", business: "PW-1 examined in chief. Documents marked Ex. A1 to A6." },
      { at: -21, purpose: "D.W.1 cross", business: "DW-1 cross-examined. Defendant's side evidence closed." },
    ],
    next: { at: 5, purpose: "Arguments", item: 47 },
    aliases: ["veedu", "வீடு", "house", "property", "சொத்து"],
  },
  {
    cnr: "WBKO010056782022",
    caseType: "Ejectment Suit",
    family: "civil",
    caseNumber: "Ejectment Suit 5678/2022",
    state: "West Bengal",
    judge: "Judge, 6th Bench, City Civil Court",
    filed: -800,
    petitioner: { name: "Rafiq Sheikh", local: { bn: "রফিক শেখ", en: "Rafiq Sheikh", hi: "रफ़ीक़ शेख़", mr: "रफीक शेख", ta: "ரஃபீக் ஷேக்" } },
    respondent: { name: "Anjali Ghosh", local: { bn: "অঞ্জলি ঘোষ", en: "Anjali Ghosh", hi: "अंजलि घोष", mr: "अंजली घोष", ta: "அஞ்சலி கோஷ்" } },
    hearings: [
      { at: -90, purpose: "S/R awaited", business: "Service report of summons awaited." },
      { at: -50, purpose: "W.S.", business: "Written statement filed by defendant." },
      { at: -15, purpose: "For orders on I.A.", business: "Heard on injunction petition. Order reserved." },
    ],
    next: { at: 11, purpose: "Framing of issues" },
    aliases: ["bari", "বাড়ি", "ভাড়া", "bhara", "rent", "house"],
  },
  {
    cnr: "UPLK020034562023",
    caseType: "Motor Accident Claim Petition",
    family: "motor",
    caseNumber: "M.A.C.P. 3456/2023",
    state: "Uttar Pradesh",
    judge: "Presiding Officer, MACT",
    filed: -500,
    petitioner: { name: "Rekha Verma", local: { hi: "रेखा वर्मा", en: "Rekha Verma", bn: "রেখা ভার্মা", mr: "रेखा वर्मा", ta: "ரேகா வர்மா" } },
    respondent: { name: "United India Insurance Co.", local: { hi: "यूनाइटेड इंडिया इंश्योरेंस कंपनी", en: "United India Insurance Company", bn: "ইউনাইটেড ইন্ডিয়া ইন্স্যুরেন্স", mr: "युनायटेड इंडिया इन्शुरन्स", ta: "யுனைடெட் இந்தியா இன்ஷூரன்ஸ்" } },
    acts: [{ act: "Motor Vehicles Act", section: "166" }],
    hearings: [
      { at: -100, purpose: "Notice to insurer", business: "Notice issued to the insurance company." },
      { at: -60, purpose: "Reply of insurance company", business: "Reply filed by the insurance company." },
      { at: -25, purpose: "Issues", business: "Issues framed." },
    ],
    next: { at: 23, purpose: "Claimant's evidence" },
    aliases: ["accident", "accident claim", "durghatna", "दुर्घटना", "एक्सीडेंट", "insurance", "बीमा"],
  },
  {
    cnr: "RJJP040011122024",
    caseType: "Criminal Case (Sec. 303 BNS)",
    family: "criminal",
    caseNumber: "Cr. Case 1112/2024",
    state: "Rajasthan",
    judge: "Additional Chief Judicial Magistrate No. 4",
    room: "4",
    filed: -300,
    petitioner: { name: "State", local: { hi: "राज्य", en: "State" } },
    respondent: { name: "Kailash Meena", advocate: "Pradeep Sharma", local: { hi: "कैलाश मीणा", en: "Kailash Meena", bn: "কৈলাশ মীনা", mr: "कैलास मीणा", ta: "கைலாஷ் மீனா" } },
    acts: [{ act: "Bharatiya Nyaya Sanhita", section: "303" }],
    hearings: [
      { at: -80, purpose: "Cognizance", business: "Charge sheet received. Cognizance taken." },
      { at: -45, purpose: "Bail", business: "Bail granted on personal bond." },
      { at: -20, purpose: "Charge framed", business: "Charge framed and read over to the accused, who pleaded not guilty." },
    ],
    next: { at: 14, purpose: "P.E.", item: 18 },
    aliases: ["chori", "चोरी", "theft", "police case", "पुलिस केस"],
  },
  {
    cnr: "DLND010009872019",
    caseType: "Civil Suit (Recovery)",
    family: "civil",
    caseNumber: "C.S. 987/2019",
    state: "Delhi",
    judge: "District Judge-01",
    filed: -2300,
    petitioner: { name: "Harpreet Kaur", local: { hi: "हरप्रीत कौर", en: "Harpreet Kaur", bn: "হরপ্রীত কৌর", mr: "हरप्रीत कौर", ta: "ஹர்பிரீத் கௌர்" } },
    respondent: { name: "Sukhwinder Singh", local: { hi: "सुखविंदर सिंह", en: "Sukhwinder Singh", bn: "সুখবিন্দর সিং", mr: "सुखविंदर सिंग", ta: "சுக்விந்தர் சிங்" } },
    hearings: [
      { at: -150, purpose: "Final arguments", business: "Final arguments heard in part." },
      { at: -95, purpose: "Final arguments", business: "Final arguments concluded. Reserved for judgment." },
      { at: -30, purpose: "Judgment", business: "Judgment pronounced. Suit decreed." },
    ],
    disposed: { at: -30, nature: "Contested — Decreed" },
    order: { at: -30, text: "Suit decreed for recovery of Rs. 2,40,000/- with interest at 9% per annum from the date of filing till realisation. Decree sheet be drawn." },
    aliases: ["paisa", "paise", "पैसे", "recovery", "वसूली", "udhaar", "उधार"],
  },
  {
    cnr: "TSHY010045212022",
    caseType: "Original Suit",
    family: "civil",
    caseNumber: "O.S. 4521/2022",
    state: "Telangana",
    judge: "VII Additional Chief Judge, City Civil Court",
    room: "7",
    filed: -820,
    petitioner: { name: "Ramu", local: { te: "రాము", en: "Ramu", hi: "रामू" } },
    respondent: { name: "Subbaiah", local: { te: "సుబ్బయ్య", en: "Subbaiah", hi: "सुब्बैया" } },
    hearings: [
      { at: -140, purpose: "Appearance", business: "Defendant appeared through counsel." },
      { at: -75, purpose: "W.S.", business: "Written statement filed by defendant." },
      { at: -18, purpose: "Framing of issues", business: "Counsel for plaintiff sought time to file draft issues. Adjourned." },
    ],
    next: { at: 9, purpose: "Framing of issues", item: 12 },
    aliases: ["bhoomi", "భూమి", "polam", "పొలం", "land", "zameen"],
  },
  {
    cnr: "GJAH020061232024",
    caseType: "Criminal Case (Sec. 138 N.I. Act)",
    family: "cheque",
    caseNumber: "Cr. Case 6123/2024",
    state: "Gujarat",
    judge: "Additional Chief Metropolitan Magistrate, Court No. 12",
    room: "12",
    filed: -260,
    petitioner: { name: "Ramesh Patel", local: { gu: "રમેશ પટેલ", en: "Ramesh Patel", hi: "रमेश पटेल" } },
    respondent: { name: "Suresh Shah", local: { gu: "સુરેશ શાહ", en: "Suresh Shah", hi: "सुरेश शाह" } },
    acts: [{ act: "Negotiable Instruments Act", section: "138" }],
    hearings: [
      { at: -90, purpose: "Summons", business: "Summons issued to accused." },
      { at: -48, purpose: "Appearance of accused", business: "Accused appeared. Bail bond furnished." },
      { at: -9, purpose: "Plea", business: "Particulars of offence explained. Accused pleaded not guilty." },
    ],
    next: { at: 4, purpose: "C.E.", item: 31 },
    aliases: ["cheque", "check", "ચેક", "bounce", "paisa"],
  },
  {
    cnr: "KABN010038772023",
    caseType: "Original Suit (Injunction)",
    family: "civil",
    caseNumber: "O.S. 3877/2023",
    state: "Karnataka",
    judge: "XII Additional City Civil and Sessions Judge",
    room: "12",
    filed: -520,
    petitioner: { name: "Ramappa", local: { kn: "ರಾಮಪ್ಪ", en: "Ramappa", hi: "रामप्पा" } },
    respondent: { name: "Shivanna", local: { kn: "ಶಿವಣ್ಣ", en: "Shivanna", hi: "शिवन्ना" } },
    acts: [{ act: "Code of Civil Procedure", section: "Order XXXIX Rules 1 & 2" }],
    hearings: [
      { at: -110, purpose: "S/R awaited", business: "Summons issued. Service report awaited." },
      { at: -60, purpose: "Appearance", business: "Defendant appeared in person." },
      { at: -15, purpose: "For W.S.", business: "Defendant sought time to file written statement. Granted." },
    ],
    next: { at: 12, purpose: "For W.S.", item: 9 },
    aliases: ["aasti", "ಆಸ್ತಿ", "mane", "ಮನೆ", "property", "site"],
  },
  {
    cnr: "KLER030017452023",
    caseType: "Original Petition (Maintenance)",
    family: "family",
    caseNumber: "O.P. 1745/2023",
    state: "Kerala",
    judge: "Judge, Family Court",
    room: "1",
    filed: -450,
    petitioner: { name: "Lakshmi", local: { ml: "ലക്ഷ്മി", en: "Lakshmi", hi: "लक्ष्मी" } },
    respondent: { name: "Rajan", local: { ml: "രാജൻ", en: "Rajan", hi: "राजन" } },
    hearings: [
      { at: -100, purpose: "Notice", business: "Notice served on respondent." },
      { at: -52, purpose: "Counselling", business: "Parties referred to the family counsellor." },
      { at: -10, purpose: "Counselling report", business: "Counselling failed. Report received." },
    ],
    next: { at: 6, purpose: "Petitioner's evidence", item: 26 },
    aliases: ["jeevanamsham", "ജീവനാംശം", "maintenance", "divorce", "family"],
  },
  {
    cnr: "PBLD010022082024",
    caseType: "Criminal Case (Sec. 115 BNS)",
    family: "criminal",
    caseNumber: "Cr. Case 2208/2024",
    state: "Punjab",
    judge: "Judicial Magistrate First Class",
    room: "2",
    filed: -210,
    petitioner: { name: "Gurpreet Singh", local: { pa: "ਗੁਰਪ੍ਰੀਤ ਸਿੰਘ", en: "Gurpreet Singh", hi: "गुरप्रीत सिंह" } },
    respondent: { name: "Harjit Singh", local: { pa: "ਹਰਜੀਤ ਸਿੰਘ", en: "Harjit Singh", hi: "हरजीत सिंह" } },
    acts: [{ act: "Bharatiya Nyaya Sanhita", section: "115" }],
    hearings: [
      { at: -70, purpose: "Cognizance", business: "Police report received. Cognizance taken." },
      { at: -38, purpose: "Appearance", business: "Accused appeared and was admitted to bail." },
      { at: -8, purpose: "Charge", business: "Charge framed. Accused pleaded not guilty." },
    ],
    next: { at: 15, purpose: "P.W. 1", item: 55 },
    aliases: ["ladai", "ਲੜਾਈ", "maar peet", "ਕੁੱਟਮਾਰ", "fight", "police case"],
  },
];

/** Example lines for the "try saying" chips (people without a mic). */
export const DEMO_UTTERANCES: { lang: Lang; text: string }[] = [
  { lang: "hi", text: "Mera Patna civil court mein zameen ka case hai, umm, Ram Prasad versus Shyam Lal" },
  { lang: "hi", text: "सीता देवी बनाम मोहन यादव, पूर्णिया फ़ैमिली कोर्ट" },
  { lang: "mr", text: "माझी केस पुणे कोर्टात आहे, सुनीता पवार विरुद्ध गणेश शिंदे" },
  { lang: "ta", text: "என் வழக்கு சென்னை நீதிமன்றத்தில், முருகன் எதிர் செல்வி" },
  { lang: "bn", text: "আমার মামলা কলকাতা কোর্টে, রফিক শেখ বনাম অঞ্জলি ঘোষ" },
  { lang: "en", text: "My CNR number is B R P T zero one double zero one two three four two zero two three" },
  { lang: "en", text: "Sita Devi versus Mohan Yadav, Purnia family court" },
  { lang: "en", text: "Rekha Verma's accident claim in Lucknow" },
  { lang: "en", text: "Kailash Meena's theft case in Jaipur" },
  { lang: "hi", text: "Rekha Verma ka accident claim, Lucknow" },
  { lang: "hi", text: "Kailash Meena ka chori wala case, Jaipur" },
  { lang: "te", text: "నా కేసు హైదరాబాద్ కోర్టులో ఉంది, రాము వర్సెస్ సుబ్బయ్య" },
  { lang: "gu", text: "મારો કેસ અમદાવાદ કોર્ટમાં છે, રમેશ પટેલ વિરુદ્ધ સુરેશ શાહ" },
  { lang: "kn", text: "ನನ್ನ ಕೇಸ್ ಬೆಂಗಳೂರು ಕೋರ್ಟಿನಲ್ಲಿದೆ, ರಾಮಪ್ಪ ವಿರುದ್ಧ ಶಿವಣ್ಣ" },
  { lang: "ml", text: "എന്റെ കേസ് എറണാകുളം കുടുംബ കോടതിയിലാണ്, ലക്ഷ്മി എതിരെ രാജൻ" },
  { lang: "pa", text: "ਮੇਰਾ ਕੇਸ ਲੁਧਿਆਣਾ ਕੋਰਟ ਵਿੱਚ ਹੈ, ਗੁਰਪ੍ਰੀਤ ਸਿੰਘ ਬਨਾਮ ਹਰਜੀਤ ਸਿੰਘ" },
];

export function sampleCases(now: Date = new Date()): CaseRecord[] {
  const today = todayIst(now);
  const observedAt = now.toISOString();
  return SEEDS.map((s) => {
    const est = establishmentFor(s.cnr);
    const at = (offset: number) => addDays(today, offset);
    return {
      cnr: s.cnr,
      caseType: { label: s.caseType, family: s.family },
      caseNumber: s.caseNumber,
      filedOn: at(s.filed),
      court: {
        name: est?.name ?? s.caseType,
        local: est?.local,
        district: est?.district ?? "",
        districtLocal: est?.districtLocal,
        state: s.state,
        judge: s.judge,
        courtNumber: s.room,
      },
      petitioners: [s.petitioner],
      respondents: [s.respondent],
      acts: s.acts,
      status: s.disposed ? { disposed: true, decisionDate: at(s.disposed.at), nature: s.disposed.nature } : { disposed: false },
      nextHearing: s.next ? { date: at(s.next.at), purposeRaw: s.next.purpose, stage: classifyPurpose(s.next.purpose, s.family), item: s.next.item } : undefined,
      hearings: s.hearings.map((h) => ({
        date: at(h.at),
        purposeRaw: h.purpose,
        stage: classifyPurpose(h.purpose, s.family),
        judge: s.judge,
        business: h.business,
      })),
      orders: s.order ? [{ date: at(s.order.at), kind: s.disposed ? "final" : "interim", text: s.order.text }] : [],
      aliases: s.aliases,
      source: { kind: "sample", provider: "sample", observedAt },
    } satisfies CaseRecord;
  });
}
