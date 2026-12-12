// The Legal Lexicon.
//
// Courts write the purpose of a hearing in clerical shorthand: "P.E.",
// "Def. Ev.", "For W.S.", "313 Cr.P.C.", "S/R awaited". This file maps that
// shorthand to canonical stages and explains each stage in plain spoken words
// in ten languages (five here, five in stages-more.ts), so a litigant hears "the other side has to file its
// written reply" instead of "For W.S.".
//
// Order matters: more specific patterns come first. The case family decides
// ambiguous shorthand ("D.E." is defendant's evidence in a civil suit and
// defence evidence in a criminal trial).

import type { BaseLang, CaseFamily, PhraseLang, StageCode } from "@/core/domain/types";
import { MORE_STAGE_TEXT } from "@/core/lexicon/stages-more";

export type StageText = {
  /** Short name, used in the journey ("Evidence"). */
  name: string;
  /** What this stage is, in one plain sentence. */
  means: string;
  /** What happens when the case is listed for this stage next. */
  next: string;
  /** What happened when the case was last listed for this stage. */
  last: string;
};

export type StageDef = {
  code: StageCode;
  /** Side stages do not move the case along its journey (adjournment, bail, mediation...). */
  side?: boolean;
  text: Record<BaseLang, StageText>;
};

type Pattern = { stage: StageCode; re: RegExp; families?: CaseFamily[] };

const CRIMINAL: CaseFamily[] = ["criminal", "cheque"];
const NON_CRIMINAL: CaseFamily[] = ["civil", "family", "motor", "other"];

export const PATTERNS: Pattern[] = [
  { stage: "disposed", re: /\b(disposed( of)?|dismissed|decreed|withdrawn|compromised|acquitted|convicted|case closed|(suit|petition|appeal|application) (is )?allowed)\b/i },
  { stage: "lok_adalat", re: /\blok\s*adalat\b/i },
  { stage: "mediation", re: /\b(mediation|mediator|conciliation|counsel+ing|settlement)\b/i },
  { stage: "accused_statement", re: /(\b313\b|\b351\s*bnss\b|statement of (the )?accused|\bs\.?\s?\/?a\.?\b(?=.*accused)|accused statement)/i },
  { stage: "judgment", re: /\b(judg(e)?ment|pronounce|pronouncement|verdict|award)\b/i },
  // "For orders on I.A." is about an application inside the case, not the final order.
  { stage: "orders", re: /\b(for orders?|orders? on|reserved|clarification)\b(?!\s*(on\s*)?(i\.?\s?a\b|application|stay|injunction))/i },
  { stage: "arguments", re: /\b(arg(ument)?s?\.?|final hearing|f\.?\s?h\.?|hearing on merits)\b/i },
  { stage: "prosecution_evidence", re: /\b(pros(ecution)?\.?\s*ev(idence)?|complainant'?s?\s*ev(idence)?|c\.?\s?e\.?|p\.?\s?e\.?|p\.?\s?w\.?\s*\d*)\b/i, families: CRIMINAL },
  { stage: "defence_evidence", re: /\b(def(ence)?\.?\s*ev(idence)?|d\.?\s?e\.?|d\.?\s?w\.?\s*\d*)\b/i, families: CRIMINAL },
  { stage: "plaintiff_evidence", re: /\b(p\.?\s?e\.?|pl(ain)?t?(iff)?'?s?\.?\s*ev(idence)?|petitioner'?s?\s*ev(idence)?|applicant'?s?\s*ev(idence)?|p\.?\s?w\.?\s*\d*)\b/i, families: NON_CRIMINAL },
  { stage: "defendant_evidence", re: /\b(d\.?\s?e\.?|def(endant)?'?s?\.?\s*ev(idence)?|respondent'?s?\s*ev(idence)?|r\.?\s?w\.?\s*\d*|d\.?\s?w\.?\s*\d*)\b/i, families: NON_CRIMINAL },
  { stage: "evidence", re: /\b(evidence|witness(es)?|examination|cross|chief|affidavit in evidence)\b/i },
  { stage: "plea", re: /\b(plea|251|substance of accusation|accusation explained)\b/i },
  { stage: "charge", re: /\b(charge|framing of charge|discharge)\b/i },
  { stage: "cognizance", re: /\b(cogni[sz]ance|charge\s*sheet|final report|police report)\b/i },
  { stage: "bail", re: /\b(bail|surety|bond)\b/i },
  { stage: "issues", re: /\b(issues?|framing of issues?|settlement of issues?)\b/i },
  { stage: "written_statement", re: /\b(w\.?\s?s\.?|written\s*statement|w\/s)\b/i },
  { stage: "reply", re: /\b(reply|counter|objections?|rejoinder|response|say)\b/i },
  // An application inside the case ("For orders on I.A.") is a side matter, not the final order.
  { stage: "interim_application", re: /(\bi\.?\s?a\.?(?=[\s,.)\d]|$)|\binterim\b|\binjunction\b|\bstay\b|\bmisc\.?\s*app(lication)?\b|\bm\.?\s?a\.?(?=[\s,.)\d]|$)|\binterlocutory\b)/i },
  { stage: "execution", re: /\b(execution|recovery|attachment|warrant of attachment)\b/i },
  { stage: "notice", re: /\b(notice|summons?|service|s\.?\s?\/?\s?r\.?|n\.?\s?\/?\s?r\.?|unserved|process|nbw|warrant)\b/i },
  { stage: "appearance", re: /\b(appearance|appear(ed)?|absent|presence|attendance|vakalat(nama)?|admission)\b/i },
  { stage: "filing", re: /\b(filing|registration|registered|institution|fresh|scrutiny)\b/i },
  { stage: "adjourned", re: /\b(adjourn(ed|ment)?|not taken up|on leave|p\.?\s?o\.?\s*(on )?leave|holiday|no time|strike|paucity of time|boycott)\b/i },
  // Common eCourts purposes that used to read only as "Hearing".
  // "Steps", "P.F.", "R.P.A.D.", "Dasti", "Paper publication": getting the notice served.
  { stage: "notice", re: /(\bsteps?\b|\bp\.?\s?f\.?(?=[\s,.)]|$)|\bprocess\s*fee|\br\.?\s?p\.?\s?a\.?\s?d\.?(?=[\s,.)]|$)|\bdasti\b|\bpaper\s*publication|\btalbana\b|\bcompliance\b)/i },
  // A bare "Order(s)" or "Final order": the court is to pass its order.
  { stage: "orders", re: /^\s*(?:for\s+)?(?:final\s+)?orders?\s*\.?\s*$/i },
  { stage: "issues", re: /\b(framing of points|points for determination)\b/i },
  { stage: "evidence", re: /\b(marking of (documents|exhibits)|exhibits?)\b/i },
  // "Consideration": of an application, a side matter; in a criminal case, taking up the police report.
  { stage: "interim_application", re: /\bconsideration\b.*\b(application|petition|amendment)\b|\bamendment\b/i },
  { stage: "cognizance", re: /\b(for\s+)?consideration\b/i, families: CRIMINAL },
  { stage: "appearance", re: /\b(production of (the )?accused|remand)\b/i, families: CRIMINAL },
  // A bare "Hearing": the court hears the sides on the case.
  { stage: "arguments", re: /^\s*(?:for\s+)?(?:further\s+)?hearing\s*\.?\s*$/i },
];

/** Map a court's purpose text to a canonical stage. */
export function classifyPurpose(raw: string, family: CaseFamily = "other"): StageCode {
  const text = raw.trim();
  if (!text) return "misc";
  // A purpose often names a main stage and a side matter ("Adjourned for P.E.",
  // "For W.S. and reply to I.A."): the main stage wins.
  let side: StageCode | undefined;
  for (const p of PATTERNS) {
    if (p.families && !p.families.includes(family)) continue;
    if (!p.re.test(text)) continue;
    if (!STAGE_SIDE.has(p.stage)) return p.stage;
    side ??= p.stage;
  }
  return side ?? "misc";
}

const STAGE_SIDE = new Set<StageCode>(["adjourned", "bail", "mediation", "lok_adalat", "interim_application", "misc"]);

const T = (name: string, means: string, next: string, last: string): StageText => ({ name, means, next, last });

export const STAGES: Record<StageCode, StageDef> = {
  filing: {
    code: "filing",
    text: {
      hi: T("केस दर्ज", "केस कोर्ट में दर्ज किया गया है।", "कोर्ट देखेगा कि केस ठीक से दर्ज हुआ है या नहीं", "केस कोर्ट में दर्ज हुआ"),
      en: T("Case filed", "The case has been filed in court.", "the court will check that the case is filed properly", "the case was filed in court"),
      mr: T("केस दाखल", "केस कोर्टात दाखल झाली आहे.", "केस नीट दाखल झाली आहे का ते कोर्ट पाहील", "केस कोर्टात दाखल झाली"),
      bn: T("মামলা দায়ের", "মামলাটি কোর্টে দায়ের হয়েছে।", "কোর্ট দেখবে মামলাটি ঠিকভাবে দায়ের হয়েছে কিনা", "মামলাটি কোর্টে দায়ের হয়েছিল"),
      ta: T("வழக்கு பதிவு", "வழக்கு நீதிமன்றத்தில் பதிவு செய்யப்பட்டுள்ளது.", "வழக்கு சரியாகப் பதிவானதா என்று நீதிமன்றம் பார்க்கும்", "வழக்கு நீதிமன்றத்தில் பதிவு செய்யப்பட்டது"),
    },
  },
  notice: {
    code: "notice",
    text: {
      hi: T("नोटिस / समन", "दूसरी पार्टी तक कोर्ट का नोटिस या समन पहुँचाया जा रहा है।", "देखा जाएगा कि दूसरी पार्टी को नोटिस मिला या नहीं", "दूसरी पार्टी को नोटिस भेजने की बात हुई"),
      en: T("Notice / summons", "The court's notice or summons is being delivered to the other side.", "the court will check whether the other side received the notice", "the court dealt with sending notice to the other side"),
      mr: T("नोटीस / समन्स", "दुसऱ्या पक्षाला कोर्टाची नोटीस किंवा समन्स पोहोचवली जात आहे.", "दुसऱ्या पक्षाला नोटीस मिळाली का ते पाहिले जाईल", "दुसऱ्या पक्षाला नोटीस पाठवण्याबद्दल कामकाज झाले"),
      bn: T("নোটিস / সমন", "অন্য পক্ষের কাছে কোর্টের নোটিস বা সমন পৌঁছানো হচ্ছে।", "দেখা হবে অন্য পক্ষ নোটিস পেয়েছে কিনা", "অন্য পক্ষকে নোটিস পাঠানোর কাজ হয়েছিল"),
      ta: T("அறிவிப்பு / அழைப்பாணை", "எதிர் தரப்புக்கு நீதிமன்ற அறிவிப்பு அல்லது அழைப்பாணை அனுப்பப்படுகிறது.", "எதிர் தரப்புக்கு அறிவிப்பு கிடைத்ததா என்று பார்க்கப்படும்", "எதிர் தரப்புக்கு அறிவிப்பு அனுப்புவது பற்றி விசாரணை நடந்தது"),
    },
  },
  appearance: {
    code: "appearance",
    text: {
      hi: T("हाज़िरी", "दोनों पार्टियों को कोर्ट में हाज़िर होना होता है।", "दोनों पार्टियों को कोर्ट में हाज़िर होना है", "दोनों पार्टियों की हाज़िरी हुई"),
      en: T("Appearance", "Both sides have to be present in court.", "both sides have to be present in court", "both sides were called to appear"),
      mr: T("हजेरी", "दोन्ही पक्षांनी कोर्टात हजर राहायचे असते.", "दोन्ही पक्षांनी कोर्टात हजर राहायचे आहे", "दोन्ही पक्षांची हजेरी झाली"),
      bn: T("হাজিরা", "দুই পক্ষকে কোর্টে হাজির থাকতে হয়।", "দুই পক্ষকে কোর্টে হাজির থাকতে হবে", "দুই পক্ষকে হাজির হতে বলা হয়েছিল"),
      ta: T("ஆஜர்", "இரு தரப்பினரும் நீதிமன்றத்தில் ஆஜராக வேண்டும்.", "இரு தரப்பினரும் நீதிமன்றத்தில் ஆஜராக வேண்டும்", "இரு தரப்பினரும் ஆஜராக அழைக்கப்பட்டனர்"),
    },
  },
  written_statement: {
    code: "written_statement",
    text: {
      hi: T("लिखित जवाब", "दूसरी पार्टी केस पर अपना लिखित जवाब देती है।", "दूसरी पार्टी को अपना लिखित जवाब देना है", "दूसरी पार्टी को लिखित जवाब देने का समय दिया गया"),
      en: T("Written reply", "The other side gives its written answer to the case.", "the other side has to file its written reply", "the other side was given time to file its written reply"),
      mr: T("लेखी उत्तर", "दुसरा पक्ष केसवर आपले लेखी उत्तर देतो.", "दुसऱ्या पक्षाला आपले लेखी उत्तर द्यायचे आहे", "दुसऱ्या पक्षाला लेखी उत्तर देण्यासाठी वेळ दिला गेला"),
      bn: T("লিখিত জবাব", "অন্য পক্ষ মামলার লিখিত জবাব দেয়।", "অন্য পক্ষকে লিখিত জবাব দিতে হবে", "অন্য পক্ষকে লিখিত জবাব দেওয়ার সময় দেওয়া হয়েছিল"),
      ta: T("எழுத்து மூல பதில்", "எதிர் தரப்பு வழக்குக்கு எழுத்து மூலம் பதில் தருகிறது.", "எதிர் தரப்பு எழுத்து மூல பதிலைத் தர வேண்டும்", "எதிர் தரப்புக்கு எழுத்து மூல பதில் தர நேரம் கொடுக்கப்பட்டது"),
    },
  },
  reply: {
    code: "reply",
    text: {
      hi: T("जवाब", "दूसरी पार्टी किसी अर्ज़ी पर अपना जवाब देती है।", "दूसरी पार्टी को अपना जवाब देना है", "जज ने दूसरी पार्टी को जवाब देने का समय दिया"),
      en: T("Reply", "The other side answers an application or claim.", "the other side has to file its reply", "the judge gave the other side time to file its reply"),
      mr: T("उत्तर", "दुसरा पक्ष अर्जावर आपले उत्तर देतो.", "दुसऱ्या पक्षाला आपले उत्तर द्यायचे आहे", "न्यायाधीशांनी दुसऱ्या पक्षाला उत्तर देण्यासाठी वेळ दिला"),
      bn: T("জবাব", "অন্য পক্ষ কোনো আবেদনের জবাব দেয়।", "অন্য পক্ষকে তাদের জবাব দিতে হবে", "বিচারক অন্য পক্ষকে জবাব দেওয়ার সময় দিয়েছেন"),
      ta: T("பதில்", "எதிர் தரப்பு ஒரு மனுவுக்கு பதில் தருகிறது.", "எதிர் தரப்பு தங்கள் பதிலைத் தர வேண்டும்", "நீதிபதி எதிர் தரப்புக்கு பதில் தர நேரம் கொடுத்தார்"),
    },
  },
  issues: {
    code: "issues",
    text: {
      hi: T("मुद्दे तय होना", "जज तय करते हैं कि केस में किन बातों पर फ़ैसला होना है।", "जज तय करेंगे कि केस में किन मुद्दों पर सुनवाई होगी", "केस के मुद्दे तय करने पर सुनवाई हुई"),
      en: T("Framing issues", "The judge decides which questions the case will settle.", "the judge will decide the questions the case has to answer", "the court worked on framing the issues of the case"),
      mr: T("मुद्दे ठरवणे", "केसमध्ये कोणत्या मुद्द्यांवर निर्णय व्हायचा ते न्यायाधीश ठरवतात.", "केसचे मुद्दे न्यायाधीश ठरवतील", "केसचे मुद्दे ठरवण्यावर सुनावणी झाली"),
      bn: T("বিচার্য বিষয় ঠিক করা", "বিচারক ঠিক করেন মামলায় কোন কোন প্রশ্নের নিষ্পত্তি হবে।", "বিচারক মামলার বিচার্য বিষয় ঠিক করবেন", "মামলার বিচার্য বিষয় ঠিক করার শুনানি হয়েছিল"),
      ta: T("பிரச்சினைகள் வகுத்தல்", "வழக்கில் எந்தக் கேள்விகளுக்கு முடிவு வேண்டும் என்று நீதிபதி தீர்மானிக்கிறார்.", "வழக்கின் பிரச்சினைகளை நீதிபதி வகுப்பார்", "வழக்கின் பிரச்சினைகளை வகுப்பது பற்றி விசாரணை நடந்தது"),
    },
  },
  plaintiff_evidence: {
    code: "plaintiff_evidence",
    text: {
      hi: T("केस करने वाले की गवाही", "केस करने वाली पार्टी अपने गवाह और सबूत पेश करती है।", "केस करने वाली पार्टी के गवाह और सबूत पेश होंगे", "केस करने वाली पार्टी की गवाही हुई"),
      en: T("Petitioner's evidence", "The side that filed the case presents its witnesses and proof.", "the side that filed the case will present its witnesses and proof", "the side that filed the case presented evidence"),
      mr: T("केस करणाऱ्याची साक्ष", "केस करणारा पक्ष आपले साक्षीदार आणि पुरावे सादर करतो.", "केस करणाऱ्या पक्षाचे साक्षीदार आणि पुरावे सादर होतील", "केस करणाऱ्या पक्षाची साक्ष झाली"),
      bn: T("মামলাকারীর সাক্ষ্য", "যিনি মামলা করেছেন তিনি সাক্ষী আর প্রমাণ পেশ করেন।", "মামলাকারীর সাক্ষী আর প্রমাণ পেশ হবে", "মামলাকারীর সাক্ষ্য নেওয়া হয়েছিল"),
      ta: T("வழக்கு தொடுத்தவரின் சாட்சியம்", "வழக்கு தொடுத்தவர் தன் சாட்சிகளையும் ஆதாரங்களையும் முன்வைக்கிறார்.", "வழக்கு தொடுத்தவரின் சாட்சிகளும் ஆதாரங்களும் முன்வைக்கப்படும்", "வழக்கு தொடுத்தவரின் சாட்சியம் பதிவானது"),
    },
  },
  defendant_evidence: {
    code: "defendant_evidence",
    text: {
      hi: T("दूसरी पार्टी की गवाही", "जिस पर केस हुआ है, वह पार्टी अपने गवाह और सबूत पेश करती है।", "दूसरी पार्टी के गवाह और सबूत पेश होंगे", "दूसरी पार्टी की गवाही हुई"),
      en: T("Other side's evidence", "The side the case is against presents its witnesses and proof.", "the other side will present its witnesses and proof", "the other side presented evidence"),
      mr: T("दुसऱ्या पक्षाची साक्ष", "ज्याच्यावर केस आहे तो पक्ष आपले साक्षीदार आणि पुरावे सादर करतो.", "दुसऱ्या पक्षाचे साक्षीदार आणि पुरावे सादर होतील", "दुसऱ्या पक्षाची साक्ष झाली"),
      bn: T("অন্য পক্ষের সাক্ষ্য", "যার বিরুদ্ধে মামলা, সেই পক্ষ সাক্ষী আর প্রমাণ পেশ করে।", "অন্য পক্ষের সাক্ষী আর প্রমাণ পেশ হবে", "অন্য পক্ষের সাক্ষ্য নেওয়া হয়েছিল"),
      ta: T("எதிர் தரப்பின் சாட்சியம்", "வழக்கு யார் மீதோ அந்தத் தரப்பு சாட்சிகளையும் ஆதாரங்களையும் முன்வைக்கிறது.", "எதிர் தரப்பின் சாட்சிகளும் ஆதாரங்களும் முன்வைக்கப்படும்", "எதிர் தரப்பின் சாட்சியம் பதிவானது"),
    },
  },
  evidence: {
    code: "evidence",
    text: {
      hi: T("गवाही और सबूत", "गवाहों के बयान होते हैं और सबूत पेश होते हैं।", "गवाही और सबूत पेश होंगे", "गवाही और सबूत की सुनवाई हुई"),
      en: T("Evidence", "Witnesses give statements and proof is presented.", "witnesses and evidence will be heard", "witnesses and evidence were heard"),
      mr: T("साक्ष आणि पुरावे", "साक्षीदारांचे जबाब होतात आणि पुरावे सादर होतात.", "साक्ष आणि पुरावे सादर होतील", "साक्ष आणि पुरावे ऐकले गेले"),
      bn: T("সাক্ষ্য ও প্রমাণ", "সাক্ষীরা বক্তব্য দেন আর প্রমাণ পেশ হয়।", "সাক্ষী আর প্রমাণ শোনা হবে", "সাক্ষী আর প্রমাণ শোনা হয়েছিল"),
      ta: T("சாட்சியம்", "சாட்சிகள் வாக்குமூலம் தருகிறார்கள், ஆதாரங்கள் முன்வைக்கப்படுகின்றன.", "சாட்சிகளும் ஆதாரங்களும் விசாரிக்கப்படும்", "சாட்சிகளும் ஆதாரங்களும் விசாரிக்கப்பட்டன"),
    },
  },
  cognizance: {
    code: "cognizance",
    text: {
      hi: T("कोर्ट का संज्ञान", "कोर्ट पुलिस रिपोर्ट या शिकायत देखकर तय करता है कि केस आगे चलेगा।", "कोर्ट तय करेगा कि केस आगे चलेगा या नहीं", "कोर्ट ने पुलिस रिपोर्ट या शिकायत पर विचार किया"),
      en: T("Court takes note", "The court reads the police report or complaint and decides whether the case goes ahead.", "the court will decide whether the case goes ahead", "the court considered the police report or complaint"),
      mr: T("कोर्टाची दखल", "पोलीस अहवाल किंवा तक्रार पाहून केस पुढे चालेल का ते कोर्ट ठरवते.", "केस पुढे चालेल का ते कोर्ट ठरवेल", "कोर्टाने पोलीस अहवाल किंवा तक्रारीवर विचार केला"),
      bn: T("আদালতের গ্রহণ", "পুলিশ রিপোর্ট বা অভিযোগ দেখে আদালত ঠিক করে মামলা এগোবে কিনা।", "আদালত ঠিক করবে মামলা এগোবে কিনা", "আদালত পুলিশ রিপোর্ট বা অভিযোগ বিবেচনা করেছে"),
      ta: T("நீதிமன்றம் கவனத்தில் எடுத்தல்", "காவல் அறிக்கை அல்லது புகாரைப் பார்த்து வழக்கு தொடருமா என்று நீதிமன்றம் முடிவு செய்கிறது.", "வழக்கு தொடருமா என்று நீதிமன்றம் முடிவு செய்யும்", "காவல் அறிக்கை அல்லது புகாரை நீதிமன்றம் பரிசீலித்தது"),
    },
  },
  bail: {
    code: "bail",
    side: true,
    text: {
      hi: T("ज़मानत", "आरोपी को केस चलने तक बाहर रहने की इजाज़त पर सुनवाई होती है।", "ज़मानत पर सुनवाई होगी", "ज़मानत पर सुनवाई हुई"),
      en: T("Bail", "The court hears whether the accused can stay free while the case goes on.", "the court will hear the bail matter", "the court heard the bail matter"),
      mr: T("जामीन", "केस चालू असताना आरोपीला बाहेर राहू द्यावे का यावर सुनावणी होते.", "जामिनावर सुनावणी होईल", "जामिनावर सुनावणी झाली"),
      bn: T("জামিন", "মামলা চলাকালীন অভিযুক্ত বাইরে থাকতে পারবেন কিনা তার শুনানি হয়।", "জামিনের শুনানি হবে", "জামিনের শুনানি হয়েছিল"),
      ta: T("பிணை", "வழக்கு நடக்கும்போது குற்றம் சாட்டப்பட்டவர் வெளியே இருக்கலாமா என்று விசாரிக்கப்படுகிறது.", "பிணை மனு விசாரிக்கப்படும்", "பிணை மனு விசாரிக்கப்பட்டது"),
    },
  },
  charge: {
    code: "charge",
    text: {
      hi: T("आरोप तय होना", "जज तय करते हैं कि आरोपी पर कौन-से आरोप लगेंगे।", "जज आरोप तय करने पर सुनवाई करेंगे", "आरोपों पर सुनवाई हुई"),
      en: T("Framing charges", "The judge decides which charges the accused will face.", "the judge will hear and decide the charges", "the court heard arguments on the charges"),
      mr: T("आरोप निश्चिती", "आरोपीवर कोणते आरोप लावायचे ते न्यायाधीश ठरवतात.", "आरोप निश्चित करण्यावर सुनावणी होईल", "आरोपांवर सुनावणी झाली"),
      bn: T("অভিযোগ গঠন", "বিচারক ঠিক করেন অভিযুক্তের বিরুদ্ধে কোন অভিযোগ থাকবে।", "অভিযোগ গঠনের শুনানি হবে", "অভিযোগ নিয়ে শুনানি হয়েছিল"),
      ta: T("குற்றச்சாட்டு வகுத்தல்", "குற்றம் சாட்டப்பட்டவர் மீது எந்தக் குற்றச்சாட்டுகள் என்று நீதிபதி முடிவு செய்கிறார்.", "குற்றச்சாட்டுகளை முடிவு செய்ய விசாரணை நடக்கும்", "குற்றச்சாட்டுகள் மீது விசாரணை நடந்தது"),
    },
  },
  plea: {
    code: "plea",
    text: {
      hi: T("आरोप पढ़कर सुनाना", "आरोपी को आरोप बताए जाते हैं और पूछा जाता है कि वह मानता है या नहीं।", "आरोपी को आरोप पढ़कर सुनाए जाएँगे", "आरोपी को आरोप बताए गए और उसका जवाब लिया गया"),
      en: T("Plea", "The accused is told the accusation and asked whether they admit it.", "the accusation will be explained to the accused", "the accusation was explained and the accused gave a plea"),
      mr: T("आरोप वाचून दाखवणे", "आरोपीला आरोप सांगितले जातात आणि तो मान्य करतो का ते विचारले जाते.", "आरोपीला आरोप वाचून दाखवले जातील", "आरोपीला आरोप सांगितले गेले आणि त्याचे उत्तर घेतले गेले"),
      bn: T("অভিযোগ পড়ে শোনানো", "অভিযুক্তকে অভিযোগ জানানো হয় এবং জিজ্ঞেস করা হয় তিনি মানেন কিনা।", "অভিযুক্তকে অভিযোগ পড়ে শোনানো হবে", "অভিযুক্তকে অভিযোগ জানানো হয়েছিল এবং তাঁর উত্তর নেওয়া হয়েছিল"),
      ta: T("குற்றச்சாட்டு வாசித்தல்", "குற்றச்சாட்டு வாசிக்கப்பட்டு, ஒப்புக்கொள்கிறாரா என்று கேட்கப்படுகிறது.", "குற்றச்சாட்டு வாசித்துக் காட்டப்படும்", "குற்றச்சாட்டு விளக்கப்பட்டு பதில் பெறப்பட்டது"),
    },
  },
  prosecution_evidence: {
    code: "prosecution_evidence",
    text: {
      hi: T("शिकायत करने वाले की गवाही", "शिकायत करने वाले या सरकार की तरफ़ से गवाह और सबूत पेश होते हैं।", "शिकायत करने वाले की तरफ़ से गवाह और सबूत पेश होंगे", "शिकायत करने वाले की तरफ़ की गवाही हुई"),
      en: T("Complainant's evidence", "The complainant or the prosecution presents witnesses and proof.", "the complainant's side will present witnesses and proof", "the complainant's side presented evidence"),
      mr: T("तक्रारदाराची साक्ष", "तक्रारदार किंवा सरकारी पक्ष साक्षीदार आणि पुरावे सादर करतो.", "तक्रारदाराच्या बाजूने साक्षीदार आणि पुरावे सादर होतील", "तक्रारदाराच्या बाजूची साक्ष झाली"),
      bn: T("অভিযোগকারীর সাক্ষ্য", "অভিযোগকারী বা সরকার পক্ষ সাক্ষী আর প্রমাণ পেশ করে।", "অভিযোগকারীর পক্ষে সাক্ষী আর প্রমাণ পেশ হবে", "অভিযোগকারীর পক্ষের সাক্ষ্য নেওয়া হয়েছিল"),
      ta: T("புகார்தாரரின் சாட்சியம்", "புகார்தாரர் அல்லது அரசுத் தரப்பு சாட்சிகளையும் ஆதாரங்களையும் முன்வைக்கிறது.", "புகார்தாரர் தரப்பு சாட்சிகளும் ஆதாரங்களும் முன்வைக்கப்படும்", "புகார்தாரர் தரப்பின் சாட்சியம் பதிவானது"),
    },
  },
  accused_statement: {
    code: "accused_statement",
    text: {
      hi: T("आरोपी का बयान", "जज आरोपी से सबूतों के बारे में सीधे सवाल पूछते हैं।", "जज आरोपी का बयान दर्ज करेंगे", "आरोपी का बयान दर्ज हुआ"),
      en: T("Accused's statement", "The judge asks the accused directly about the evidence.", "the judge will record the accused's statement", "the accused's statement was recorded"),
      mr: T("आरोपीचा जबाब", "न्यायाधीश आरोपीला पुराव्यांबद्दल थेट प्रश्न विचारतात.", "न्यायाधीश आरोपीचा जबाब नोंदवतील", "आरोपीचा जबाब नोंदवला गेला"),
      bn: T("অভিযুক্তের বয়ান", "বিচারক প্রমাণ নিয়ে অভিযুক্তকে সরাসরি প্রশ্ন করেন।", "বিচারক অভিযুক্তের বয়ান নেবেন", "অভিযুক্তের বয়ান নেওয়া হয়েছিল"),
      ta: T("குற்றம் சாட்டப்பட்டவரின் வாக்குமூலம்", "ஆதாரங்களைப் பற்றி நீதிபதி நேரடியாகக் கேள்வி கேட்கிறார்.", "நீதிபதி வாக்குமூலத்தைப் பதிவு செய்வார்", "வாக்குமூலம் பதிவு செய்யப்பட்டது"),
    },
  },
  defence_evidence: {
    code: "defence_evidence",
    text: {
      hi: T("बचाव की गवाही", "आरोपी अपने बचाव में गवाह और सबूत पेश कर सकता है।", "बचाव पक्ष के गवाह और सबूत पेश होंगे", "बचाव पक्ष की गवाही हुई"),
      en: T("Defence evidence", "The accused may present witnesses and proof in their defence.", "the defence will present its witnesses and proof", "the defence presented evidence"),
      mr: T("बचावाची साक्ष", "आरोपी आपल्या बचावासाठी साक्षीदार आणि पुरावे सादर करू शकतो.", "बचाव पक्षाचे साक्षीदार आणि पुरावे सादर होतील", "बचाव पक्षाची साक्ष झाली"),
      bn: T("আত্মপক্ষের সাক্ষ্য", "অভিযুক্ত নিজের পক্ষে সাক্ষী আর প্রমাণ পেশ করতে পারেন।", "আত্মপক্ষের সাক্ষী আর প্রমাণ পেশ হবে", "আত্মপক্ষের সাক্ষ্য নেওয়া হয়েছিল"),
      ta: T("எதிர்வாத சாட்சியம்", "குற்றம் சாட்டப்பட்டவர் தன் தரப்பில் சாட்சிகளை முன்வைக்கலாம்.", "எதிர்வாதத் தரப்பு சாட்சிகள் முன்வைக்கப்படும்", "எதிர்வாதத் தரப்பின் சாட்சியம் பதிவானது"),
    },
  },
  arguments: {
    code: "arguments",
    text: {
      hi: T("बहस", "दोनों तरफ़ के वकील जज के सामने अपनी बात रखते हैं।", "दोनों तरफ़ के वकील बहस करेंगे", "दोनों तरफ़ के वकीलों ने बहस की"),
      en: T("Arguments", "Lawyers for both sides make their case before the judge.", "lawyers for both sides will argue", "lawyers for both sides argued"),
      mr: T("युक्तिवाद", "दोन्ही बाजूंचे वकील न्यायाधीशांसमोर आपली बाजू मांडतात.", "दोन्ही बाजूंचा युक्तिवाद होईल", "दोन्ही वकिलांनी युक्तिवाद केला"),
      bn: T("সওয়াল-জবাব", "দুই পক্ষের উকিল বিচারকের সামনে নিজেদের কথা বলেন।", "দুই পক্ষের সওয়াল-জবাব হবে", "দুই পক্ষের উকিল সওয়াল করেছেন"),
      ta: T("வாதம்", "இரு தரப்பு வழக்கறிஞர்களும் நீதிபதி முன் வாதிடுகிறார்கள்.", "இரு தரப்பும் வாதாடும்", "இரு தரப்பு வழக்கறிஞர்களும் வாதாடினர்"),
    },
  },
  judgment: {
    code: "judgment",
    text: {
      hi: T("फ़ैसला", "जज केस का फ़ैसला सुनाते हैं।", "जज फ़ैसला सुना सकते हैं", "फ़ैसला सुरक्षित रखा गया"),
      en: T("Judgment", "The judge announces the decision in the case.", "the judge may announce the decision", "the judge reserved the decision"),
      mr: T("निकाल", "न्यायाधीश केसचा निकाल देतात.", "न्यायाधीश निकाल देऊ शकतात", "निर्णय राखून ठेवला गेला"),
      bn: T("রায়", "বিচারক মামলার রায় ঘোষণা করেন।", "বিচারক রায় দিতে পারেন", "রায় সংরক্ষিত রাখা হয়েছে"),
      ta: T("தீர்ப்பு", "நீதிபதி வழக்கின் தீர்ப்பை அறிவிக்கிறார்.", "நீதிபதி தீர்ப்பு சொல்லலாம்", "தீர்ப்பு ஒத்திவைக்கப்பட்டது"),
    },
  },
  orders: {
    code: "orders",
    text: {
      hi: T("आदेश", "जज किसी अर्ज़ी या मुद्दे पर आदेश देते हैं।", "जज आदेश सुना सकते हैं", "आदेश के लिए सुनवाई हुई"),
      en: T("Orders", "The judge gives an order on an application or point.", "the judge may pass an order", "the matter was heard for orders"),
      mr: T("आदेश", "न्यायाधीश एखाद्या अर्जावर किंवा मुद्द्यावर आदेश देतात.", "न्यायाधीश आदेश देऊ शकतात", "आदेशासाठी सुनावणी झाली"),
      bn: T("আদেশ", "বিচারক কোনো আবেদন বা বিষয়ে আদেশ দেন।", "বিচারক আদেশ দিতে পারেন", "আদেশের জন্য শুনানি হয়েছিল"),
      ta: T("உத்தரவு", "ஒரு மனு அல்லது விஷயத்தில் நீதிபதி உத்தரவிடுகிறார்.", "நீதிபதி உத்தரவிடலாம்", "உத்தரவுக்காக விசாரணை நடந்தது"),
    },
  },
  mediation: {
    code: "mediation",
    side: true,
    text: {
      hi: T("मध्यस्थता", "एक मध्यस्थ दोनों पार्टियों के बीच समझौते की कोशिश करता है।", "समझौते (मध्यस्थता) की बात होगी", "समझौते के लिए मध्यस्थता हुई"),
      en: T("Mediation", "A mediator helps both sides try to settle.", "there will be a mediation meeting to try to settle", "both sides tried to settle through mediation"),
      mr: T("मध्यस्थी", "मध्यस्थ दोन्ही पक्षांमध्ये तडजोडीचा प्रयत्न करतो.", "तडजोडीसाठी मध्यस्थी बैठक होईल", "तडजोडीसाठी मध्यस्थी झाली"),
      bn: T("মধ্যস্থতা", "একজন মধ্যস্থ দুই পক্ষের মীমাংসার চেষ্টা করেন।", "মীমাংসার জন্য মধ্যস্থতার বৈঠক হবে", "মীমাংসার জন্য মধ্যস্থতা হয়েছিল"),
      ta: T("மத்தியஸ்தம்", "ஒரு மத்தியஸ்தர் இரு தரப்பையும் சமரசம் செய்ய முயல்கிறார்.", "சமரசத்துக்கான மத்தியஸ்தக் கூட்டம் நடக்கும்", "சமரசத்துக்காக மத்தியஸ்தம் நடந்தது"),
    },
  },
  lok_adalat: {
    code: "lok_adalat",
    side: true,
    text: {
      hi: T("लोक अदालत", "लोक अदालत में आपसी समझौते से केस निपटाने की कोशिश होती है।", "केस लोक अदालत में रखा जाएगा", "केस लोक अदालत में रखा गया"),
      en: T("Lok Adalat", "A people's court where cases are settled by agreement.", "the case will be placed before the Lok Adalat", "the case was placed before the Lok Adalat"),
      mr: T("लोक अदालत", "लोक अदालतीत आपसी तडजोडीने केस मिटवण्याचा प्रयत्न होतो.", "केस लोक अदालतीत ठेवली जाईल", "केस लोक अदालतीत ठेवली गेली"),
      bn: T("লোক আদালত", "লোক আদালতে আপসে মামলা মেটানোর চেষ্টা হয়।", "মামলাটি লোক আদালতে উঠবে", "মামলাটি লোক আদালতে উঠেছিল"),
      ta: T("லோக் அதாலத்", "மக்கள் நீதிமன்றத்தில் இணக்கமாக வழக்கு முடிக்க முயற்சி நடக்கும்.", "வழக்கு லோக் அதாலத் முன் வைக்கப்படும்", "வழக்கு லோக் அதாலத் முன் வைக்கப்பட்டது"),
    },
  },
  interim_application: {
    code: "interim_application",
    side: true,
    text: {
      hi: T("बीच की अर्ज़ी", "केस के बीच में किसी अर्ज़ी (जैसे रोक या स्टे) पर सुनवाई होती है।", "एक अर्ज़ी (जैसे रोक या स्टे) पर सुनवाई होगी", "एक अर्ज़ी (जैसे रोक या स्टे) पर सुनवाई हुई"),
      en: T("Application", "An application within the case, like a stay, is heard.", "an application, such as a stay, will be heard", "an application, such as a stay, was heard"),
      mr: T("मधला अर्ज", "केसदरम्यान एखाद्या अर्जावर (उदा. स्थगिती) सुनावणी होते.", "एका अर्जावर (उदा. स्थगिती) सुनावणी होईल", "एका अर्जावर (उदा. स्थगिती) सुनावणी झाली"),
      bn: T("অন্তর্বর্তী আবেদন", "মামলার মাঝে কোনো আবেদনের (যেমন স্থগিতাদেশ) শুনানি হয়।", "একটি আবেদনের (যেমন স্থগিতাদেশ) শুনানি হবে", "একটি আবেদনের (যেমন স্থগিতাদেশ) শুনানি হয়েছিল"),
      ta: T("இடைக்கால மனு", "வழக்கின் நடுவே தடை போன்ற ஒரு மனு விசாரிக்கப்படுகிறது.", "தடை போன்ற ஒரு மனு விசாரிக்கப்படும்", "தடை போன்ற ஒரு மனு விசாரிக்கப்பட்டது"),
    },
  },
  execution: {
    code: "execution",
    text: {
      hi: T("फ़ैसले पर अमल", "फ़ैसले को लागू करवाने की कार्यवाही चल रही है।", "फ़ैसले को लागू करवाने पर सुनवाई होगी", "फ़ैसले को लागू करवाने पर सुनवाई हुई"),
      en: T("Execution", "Steps are being taken to carry out the court's decision.", "the court will hear the steps to carry out its decision", "the court heard the steps to carry out its decision"),
      mr: T("निकालाची अंमलबजावणी", "निकाल अमलात आणण्याची कार्यवाही चालू आहे.", "निकाल अमलात आणण्यावर सुनावणी होईल", "निकाल अमलात आणण्यावर सुनावणी झाली"),
      bn: T("রায় কার্যকর", "রায় কার্যকর করার প্রক্রিয়া চলছে।", "রায় কার্যকর করার শুনানি হবে", "রায় কার্যকর করার শুনানি হয়েছিল"),
      ta: T("தீர்ப்பை நிறைவேற்றுதல்", "தீர்ப்பை நடைமுறைப்படுத்தும் நடவடிக்கை நடக்கிறது.", "தீர்ப்பை நிறைவேற்றுவது பற்றி விசாரணை நடக்கும்", "தீர்ப்பை நிறைவேற்றுவது பற்றி விசாரணை நடந்தது"),
    },
  },
  adjourned: {
    code: "adjourned",
    side: true,
    text: {
      hi: T("सुनवाई टली", "उस दिन सुनवाई नहीं हो पाई और नई तारीख़ दी गई।", "सुनवाई होगी", "सुनवाई आगे बढ़ा दी गई"),
      en: T("Adjourned", "The hearing could not happen that day and a new date was given.", "the hearing will continue", "the hearing was postponed"),
      mr: T("सुनावणी पुढे ढकलली", "त्या दिवशी सुनावणी झाली नाही आणि नवी तारीख दिली गेली.", "सुनावणी होईल", "सुनावणी पुढे ढकलली गेली"),
      bn: T("শুনানি মুলতবি", "সেদিন শুনানি হয়নি, নতুন তারিখ দেওয়া হয়েছে।", "শুনানি হবে", "শুনানি পিছিয়ে দেওয়া হয়েছে"),
      ta: T("ஒத்திவைப்பு", "அன்று விசாரணை நடக்கவில்லை, புதிய தேதி கொடுக்கப்பட்டது.", "விசாரணை நடக்கும்", "விசாரணை ஒத்திவைக்கப்பட்டது"),
    },
  },
  disposed: {
    code: "disposed",
    text: {
      hi: T("केस निपटा", "केस का निपटारा हो चुका है।", "केस का निपटारा हो चुका है", "केस का निपटारा हुआ"),
      en: T("Disposed", "The case has been decided or closed.", "the case has been closed", "the case was decided or closed"),
      mr: T("केस निकाली", "केस निकाली निघाली आहे.", "केस निकाली निघाली आहे", "केस निकाली निघाली"),
      bn: T("নিষ্পত্তি", "মামলাটির নিষ্পত্তি হয়ে গেছে।", "মামলাটির নিষ্পত্তি হয়ে গেছে", "মামলাটির নিষ্পত্তি হয়েছে"),
      ta: T("முடிந்தது", "வழக்கு முடிவுக்கு வந்துவிட்டது.", "வழக்கு முடிந்துவிட்டது", "வழக்கு முடிவுக்கு வந்தது"),
    },
  },
  misc: {
    code: "misc",
    side: true,
    text: {
      hi: T("सुनवाई", "केस की सामान्य सुनवाई।", "केस की सुनवाई होगी", "केस की सुनवाई हुई"),
      en: T("Hearing", "A regular hearing of the case.", "the case will be heard", "the case was heard"),
      mr: T("सुनावणी", "केसची नेहमीची सुनावणी.", "केसची सुनावणी होईल", "केसची सुनावणी झाली"),
      bn: T("শুনানি", "মামলার সাধারণ শুনানি।", "মামলার শুনানি হবে", "মামলার শুনানি হয়েছিল"),
      ta: T("விசாரணை", "வழக்கின் வழக்கமான விசாரணை.", "வழக்கு விசாரிக்கப்படும்", "வழக்கு விசாரிக்கப்பட்டது"),
    },
  },
};

export function stageText(code: StageCode, lang: PhraseLang): StageText {
  if (lang in MORE_STAGE_TEXT) return MORE_STAGE_TEXT[lang as keyof typeof MORE_STAGE_TEXT][code];
  return STAGES[code].text[lang as BaseLang];
}

export function isSideStage(code: StageCode): boolean {
  return Boolean(STAGES[code].side);
}

/** Words people use to ask "what does X mean", mapped to the stage they mean. */
export const TERM_WORDS: { stage: StageCode; words: RegExp }[] = [
  { stage: "written_statement", words: /(written statement|w\.?s\.?\b|लिखित|लेखी|লিখিত|எழுத்து|లిఖిత|લેખિત|ಲಿಖಿತ|രേഖാമൂല|ਲਿਖਤੀ)/i },
  { stage: "reply", words: /(reply|jawab|जवाब|उत्तर|জবাব|பதில்|జవాబు|જવાબ|ಉತ್ತರ|മറുപടി|ਜਵਾਬ)/i },
  { stage: "evidence", words: /(evidence|gawahi|gavahi|saboot|गवाही|सबूत|साक्ष|পুরাব|সাক্ষ্য|சாட்சி|సాక్ష్య|సాక్షి|వాంగ్మూల|પુરાવ|પુરાવા|સાક્ષી|ಸಾಕ್ಷ್ಯ|ಸಾಕ್ಷಿ|തെളിവ്|സാക്ഷി|ਗਵਾਹੀ|ਸਬੂਤ)/i },
  { stage: "arguments", words: /(argument|bahas|बहस|युक्तिवाद|সওয়াল|வாதம்|వాదన|દલીલ|ವಾದ|വാദം|ਬਹਿਸ)/i },
  { stage: "judgment", words: /(judg(e)?ment|faisla|faisala|फ़ैसला|फैसला|निकाल|রায়|தீர்ப்பு|తీర్పు|ચુકાદો|ತೀರ್ಪು|വിധി|ਫ਼ੈਸਲਾ|ਫੈਸਲਾ)/i },
  { stage: "adjourned", words: /(adjourn|tal gayi|टल|पुढे ढकल|মুলতবি|ஒத்திவை|వాయిదా|મુલતવી|ಮುಂದೂಡ|മാറ്റിവ|ਮੁਲਤਵੀ)/i },
  { stage: "issues", words: /(issues|mudde|मुद्दे|बिचार्य|বিচার্য|பிரச்சினை|వివాదాంశ|મુદ્દા|ವಿವಾದಾಂಶ|തർക്കവിഷയ|ਮੁੱਦੇ)/i },
  { stage: "charge", words: /(charge|aarop|आरोप|অভিযোগ|குற்றச்சாட்டு|అభియోగ|આરોપ|ಆರೋಪ|കുറ്റം|ਦੋਸ਼)/i },
  { stage: "bail", words: /(bail|zamanat|jamanat|ज़मानत|जमानत|जामीन|জামিন|பிணை|ஜாமீன்|பெயில்|বেল|बेल|બેલ|ಬೇಲ್|ബെയിൽ|ਬੇਲ|బెయిల్|જામીન|ಜಾಮೀನು|ജാമ്യം|ਜ਼ਮਾਨਤ|ਜਮਾਨਤ)/i },
  { stage: "mediation", words: /(mediation|madhyasth|मध्यस्थ|মধ্যস্থ|மத்தியஸ்த|మధ్యవర్తి|મધ્યસ્થી|ಮಧ್ಯಸ್ಥ|മധ്യസ്ഥ|ਵਿਚੋਲ)/i },
  { stage: "notice", words: /(notice|summons?|samman|नोटिस|समन|নোটিস|அறிவிப்பு|నోటీసు|సమన్లు|సమన్స్|সমন|சம்மன்|ಸಮನ್ಸ್|સમન|ਸਮਨ|નોટિસ|સમન્સ|ನೋಟಿಸ್|സമൻസ്|നോട്ടീസ്|ਨੋਟਿਸ|ਸੰਮਨ)/i },
  { stage: "execution", words: /(execution|amal|अमल|अंमलबजावणी|কার্যকর|நிறைவேற்ற|అమలు|અમલ|ಜಾರಿ|നടപ്പാക്ക|ਅਮਲ)/i },
  { stage: "lok_adalat", words: /(lok adalat|लोक अदालत|লোক আদালত|லோக் அதாலத்|లోక్ అదాలత్|લોક અદાલત|ಲೋಕ ಅದಾಲತ್|ലോക് അദാലത്ത്|ਲੋਕ ਅਦਾਲਤ)/i },
];
