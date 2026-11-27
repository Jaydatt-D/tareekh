// Five fictional sample cases used as stored results for the demo. The
// people, numbers and orders are made up; they follow the shape of an eCourts
// case status page (CNR, case type, hearing history, next date, latest order)
// so the rest of the app does not care whether data is live or stored.
//
// Dates are stored as offsets from today so the demo never goes stale: one
// hearing is always two days away, so its reminder is due right now.

import type { Lang, Purpose } from "./languages";

export type Hearing = { date: string; purpose: Purpose; business: string };

export type CaseRecord = {
  cnr: string;
  caseType: string;
  caseNumber: string;
  court: string;
  district: string;
  state: string;
  petitioner: string;
  respondent: string;
  filingDate: string;
  status: "pending" | "disposed";
  hearings: Hearing[];
  nextHearing?: { date: string; purpose: Purpose };
  latestOrder?: { date: string; text: string };
  /** Names as a speaker of that language would say and read them. */
  local: Partial<Record<Lang, { petitioner: string; respondent: string; court: string; district: string }>>;
  /** Extra spellings that people may say (transliterations, nicknames). */
  aliases: string[];
  source: "sample" | "live";
  fetchedAt: string;
};

type SampleSeed = Omit<CaseRecord, "hearings" | "nextHearing" | "latestOrder" | "filingDate" | "source" | "fetchedAt"> & {
  filingOffset: number;
  hearings: { offset: number; purpose: Purpose; business: string }[];
  next?: { offset: number; purpose: Purpose };
  order?: { offset: number; text: string };
};

const SEEDS: SampleSeed[] = [
  {
    cnr: "BRPT010012342023",
    caseType: "Title Suit",
    caseNumber: "TS/1234/2023",
    court: "Civil Judge (Senior Division), Patna",
    district: "Patna",
    state: "Bihar",
    petitioner: "Ram Prasad",
    respondent: "Shyam Lal",
    status: "pending",
    filingOffset: -700,
    hearings: [
      { offset: -88, purpose: "appearance", business: "Defendant appeared through counsel. Vakalatnama filed." },
      { offset: -46, purpose: "reply", business: "Written statement not filed. Last opportunity granted to defendant." },
      { offset: -12, purpose: "reply", business: "Defendant sought time to file written statement and reply to the injunction petition. Allowed on cost of Rs. 500." },
    ],
    next: { offset: 2, purpose: "reply" },
    order: {
      offset: -12,
      text: "Heard. Learned counsel for the defendant prays for time to file written statement and reply to the petition under Order XXXIX Rules 1 and 2 CPC. In the interest of justice, time is allowed subject to payment of cost of Rs. 500/- to the plaintiff. Status quo regarding the suit land to be maintained by both parties till the next date. Put up on the next date for filing of W.S. and reply.",
    },
    local: {
      hi: { petitioner: "राम प्रसाद", respondent: "श्याम लाल", court: "पटना सिविल कोर्ट", district: "पटना" },
      en: { petitioner: "Ram Prasad", respondent: "Shyam Lal", court: "Patna civil court", district: "Patna" },
    },
    aliases: ["ram prasad", "shyam lal", "patna", "राम प्रसाद", "श्याम लाल", "पटना", "zameen", "ज़मीन", "जमीन", "land"],
  },
  {
    cnr: "BRPU020045672022",
    caseType: "Maintenance Case (Sec. 144 BNSS)",
    caseNumber: "MC/4567/2022",
    court: "Principal Judge, Family Court, Purnia",
    district: "Purnia",
    state: "Bihar",
    petitioner: "Sita Devi",
    respondent: "Mohan Yadav",
    status: "pending",
    filingOffset: -900,
    hearings: [
      { offset: -75, purpose: "mediation", business: "Referred to mediation centre. Mediation failed." },
      { offset: -40, purpose: "evidence", business: "Evidence of petitioner (PW-1) recorded. Cross-examination deferred." },
      { offset: -9, purpose: "evidence", business: "Cross-examination of PW-1 concluded. Respondent to lead evidence." },
    ],
    next: { offset: 16, purpose: "evidence" },
    order: {
      offset: -9,
      text: "Cross-examination of PW-1 concluded. Petitioner's evidence closed. Respondent is directed to produce his witnesses on the next date. Interim maintenance of Rs. 4,000/- per month as earlier ordered to continue.",
    },
    local: {
      hi: { petitioner: "सीता देवी", respondent: "मोहन यादव", court: "पूर्णिया फ़ैमिली कोर्ट", district: "पूर्णिया" },
      en: { petitioner: "Sita Devi", respondent: "Mohan Yadav", court: "Purnia family court", district: "Purnia" },
    },
    aliases: ["sita devi", "mohan yadav", "purnia", "purnea", "सीता देवी", "मोहन यादव", "पूर्णिया", "पुर्णिया", "kharcha", "maintenance", "गुज़ारा", "खर्चा"],
  },
  {
    cnr: "MHPU030078902024",
    caseType: "Summary Criminal Case (Sec. 138 N.I. Act)",
    caseNumber: "SCC/7890/2024",
    court: "Judicial Magistrate First Class, Pune",
    district: "Pune",
    state: "Maharashtra",
    petitioner: "Sunita Pawar",
    respondent: "Ganesh Shinde",
    status: "pending",
    filingOffset: -400,
    hearings: [
      { offset: -60, purpose: "appearance", business: "Accused appeared. Bail bond furnished." },
      { offset: -30, purpose: "charge", business: "Substance of accusation explained to accused. Pleaded not guilty." },
      { offset: -6, purpose: "adjourned", business: "Presiding officer on leave. Adjourned." },
    ],
    next: { offset: 9, purpose: "evidence" },
    order: {
      offset: -30,
      text: "Accused present with counsel. Particulars of offence under Section 138 of the Negotiable Instruments Act explained to the accused, who pleaded not guilty and claimed trial. Complainant to lead evidence on affidavit on the next date.",
    },
    local: {
      mr: { petitioner: "सुनीता पवार", respondent: "गणेश शिंदे", court: "पुणे न्यायालय", district: "पुणे" },
      hi: { petitioner: "सुनीता पवार", respondent: "गणेश शिंदे", court: "पुणे मजिस्ट्रेट कोर्ट", district: "पुणे" },
      en: { petitioner: "Sunita Pawar", respondent: "Ganesh Shinde", court: "Pune magistrate court", district: "Pune" },
    },
    aliases: ["sunita pawar", "ganesh shinde", "pune", "सुनीता पवार", "गणेश शिंदे", "पुणे", "cheque", "check", "चेक"],
  },
  {
    cnr: "TNCH040023452023",
    caseType: "Original Suit (Partition)",
    caseNumber: "OS/2345/2023",
    court: "Additional District Munsif Court, Chennai",
    district: "Chennai",
    state: "Tamil Nadu",
    petitioner: "Murugan K",
    respondent: "Selvi R",
    status: "pending",
    filingOffset: -600,
    hearings: [
      { offset: -70, purpose: "evidence", business: "PW-2 examined in chief." },
      { offset: -35, purpose: "evidence", business: "Cross-examination of PW-2 completed. Plaintiff side evidence closed." },
      { offset: -5, purpose: "arguments", business: "Defendant side evidence closed. Posted for arguments." },
    ],
    next: { offset: 23, purpose: "arguments" },
    order: {
      offset: -5,
      text: "Defendant side evidence closed. Both sides directed to submit written arguments. Posted for oral arguments on the next date.",
    },
    local: {
      ta: { petitioner: "முருகன்", respondent: "செல்வி", court: "சென்னை முன்சிப் நீதிமன்றம்", district: "சென்னை" },
      en: { petitioner: "Murugan K", respondent: "Selvi R", court: "Chennai munsif court", district: "Chennai" },
      hi: { petitioner: "मुरुगन", respondent: "सेल्वी", court: "चेन्नई मुंसिफ़ कोर्ट", district: "चेन्नई" },
    },
    aliases: ["murugan", "selvi", "chennai", "madras", "முருகன்", "செல்வி", "சென்னை", "நிலம்", "partition"],
  },
  {
    cnr: "WBKO050056782024",
    caseType: "Criminal Case (Sec. 303 BNS)",
    caseNumber: "CR/5678/2024",
    court: "Chief Judicial Magistrate, Kolkata",
    district: "Kolkata",
    state: "West Bengal",
    petitioner: "State",
    respondent: "Rafiq Sheikh",
    status: "pending",
    filingOffset: -300,
    hearings: [
      { offset: -50, purpose: "appearance", business: "Charge sheet received. Copies supplied to accused." },
      { offset: -21, purpose: "charge", business: "Hearing on charge. Defence sought time." },
      { offset: -3, purpose: "charge", business: "Charge framed. Accused pleaded not guilty." },
    ],
    next: { offset: 30, purpose: "evidence" },
    order: {
      offset: -3,
      text: "Charge under Section 303(2) BNS framed, read over and explained to the accused in Bengali. Accused pleaded not guilty and claimed to be tried. Prosecution to produce witnesses PW-1 and PW-2 on the next date. Bail to continue.",
    },
    local: {
      bn: { petitioner: "রাজ্য সরকার", respondent: "রফিক শেখ", court: "কলকাতা ম্যাজিস্ট্রেট কোর্ট", district: "কলকাতা" },
      en: { petitioner: "State", respondent: "Rafiq Sheikh", court: "Kolkata magistrate court", district: "Kolkata" },
      hi: { petitioner: "राज्य", respondent: "रफ़ीक शेख़", court: "कोलकाता मजिस्ट्रेट कोर्ट", district: "कोलकाता" },
    },
    aliases: ["rafiq sheikh", "rafik shaikh", "kolkata", "calcutta", "রফিক শেখ", "কলকাতা", "रफ़ीक", "रफीक शेख", "कोलकाता"],
  },
];

export function isoDateFromOffset(offsetDays: number, from = new Date()): string {
  // Dates are calendar days in India (IST).
  const ist = new Date(from.getTime() + 5.5 * 3600 * 1000);
  ist.setUTCDate(ist.getUTCDate() + offsetDays);
  return ist.toISOString().slice(0, 10);
}

export function sampleCases(now = new Date()): CaseRecord[] {
  return SEEDS.map((s) => ({
    cnr: s.cnr,
    caseType: s.caseType,
    caseNumber: s.caseNumber,
    court: s.court,
    district: s.district,
    state: s.state,
    petitioner: s.petitioner,
    respondent: s.respondent,
    status: s.status,
    filingDate: isoDateFromOffset(s.filingOffset, now),
    hearings: s.hearings.map((h) => ({ date: isoDateFromOffset(h.offset, now), purpose: h.purpose, business: h.business })),
    nextHearing: s.next ? { date: isoDateFromOffset(s.next.offset, now), purpose: s.next.purpose } : undefined,
    latestOrder: s.order ? { date: isoDateFromOffset(s.order.offset, now), text: s.order.text } : undefined,
    local: s.local,
    aliases: s.aliases,
    source: "sample",
    fetchedAt: now.toISOString(),
  }));
}

/** Short utterances judges can try without a microphone. */
export const DEMO_UTTERANCES: { lang: Lang; text: string }[] = [
  { lang: "hi", text: "Mera Patna civil court mein zameen ka case hai, umm, Ram Prasad versus Shyam Lal" },
  { lang: "hi", text: "सीता देवी बनाम मोहन यादव, पूर्णिया फ़ैमिली कोर्ट" },
  { lang: "mr", text: "माझी केस पुणे कोर्टात आहे, सुनीता पवार विरुद्ध गणेश शिंदे" },
  { lang: "ta", text: "என் வழக்கு சென்னை நீதிமன்றத்தில், முருகன் எதிர் செல்வி" },
  { lang: "bn", text: "আমার মামলা কলকাতা কোর্টে, রফিক শেখ" },
  { lang: "en", text: "My CNR number is B R P T 0 1 0 0 1 2 3 4 2 0 2 3" },
];

export function localNames(c: CaseRecord, lang: Lang) {
  return c.local[lang] ?? c.local.en ?? { petitioner: c.petitioner, respondent: c.respondent, court: c.court, district: c.district };
}
