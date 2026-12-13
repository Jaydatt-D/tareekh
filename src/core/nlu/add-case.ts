// "Add a new case", "check it on eCourts", "skip": the words that steer
// adding a case in the chat. Adding never looks in eCourts; asking does.

const ADD = /\b(add|create|register|enter|save|jodo|jod|jodna|jodni|joden|jodiye|jodo|daalo|dalo|daal|banao|bana)\b|जोड़|जोड|ऐड|डालो|डाल\s+दो|बनाओ|बना\s+दो|জোড়|যোগ\s+কর|சேர்|చేర్చ|ઉમેર|ಸೇರಿಸ|ചേർക്ക|ਜੋੜ/iu;
const NEW = /\b(new|naya|nayi|naye|another|one\s+more|ek\s+aur)\b|नया|नई|नये|नवी|नवीन|নতুন|புதிய|కొత్త|નવો|નવી|ಹೊಸ|പുതിയ|ਨਵਾਂ|ਨਵੀਂ/iu;
const CASE = /\b(case|cases|mukadma|mukadama|mukaddama|matter)\b|केस|मुक़?दमा|মামলা|கேஸ்|வழக்கு|కేసు|કેસ|ಕೇಸ್|ಪ್ರಕರಣ|കേസ്|ਕੇਸ/iu;
const THIS = /\b(this|that|it|isko|ise|iss|yeh|ye|is)\b|यह|ये|इसे|इसको|इस\s/iu;
// "Add the next date to my case", "add a note": an update to a case, not a new one.
const UPDATE = /\b(date|tareekh|tarikh|hearing|note|update|diary|lawyer|vakil|advocate|reminder|order|photo)\b|तारीख़?|सुनवाई|अपडेट|वकील|नोट|रिमाइंडर/iu;

/** "Add a new case", "mera naya case jodo", "register my case": start adding one. */
export function wantsNewCase(text: string): boolean {
  if (!ADD.test(text) || !CASE.test(text)) return false;
  if (NEW.test(text)) return true;
  return !THIS.test(text) && !UPDATE.test(text);
}

const LOOKUP =
  /e-?\s?courts?|\blook\s*(it\s+|this\s+)?up\b|\bcheck\s+(it\s+|this\s+|the\s+case\s+)?(on|in|with)\b|\bverify\b|\bsearch\s+(for\s+)?(it|this|the\s+court)|court\s+records?\s+(me|mein|main)\s+(dekh|check|dhoondh|dhundh|khoj)|ई-?\s?कोर्ट|(रिकॉर्ड|कोर्ट)\s+में\s+(देख|ढूँढ|ढूंढ|जाँच|जांच|चेक)|ই-?\s?কোর্ট|இ-?\s?கோர்ட்|ఈ-?\s?కోర్ట్|ઈ-?\s?કોર્ટ|ಇ-?\s?ಕೋರ್ಟ್|ഇ-?\s?കോർട്ട്|ਈ-?\s?ਕੋਰਟ/iu;

/** "Check it on eCourts", "look it up": the person asks for the court records. */
export function asksLookup(text: string): boolean {
  return LOOKUP.test(text);
}

const SKIP =
  /\b(skip|pass|later|none|nothing|not\s+sure|don'?t\s+know|no\s+idea|no\s+date|not\s+yet|pata\s+nahi|nahi\s+pata|maloom\s+nahi|nahi\s+hai|baad\s+mein|chhodo|chodo)\b|छोड़ो|छोड़\s+दो|छोडो|पता\s+नहीं|नहीं\s+पता|मालूम\s+नहीं|नहीं\s+है|बाद\s+में|वगळा|माहीत\s+नाही|বাদ\s+দিন|জানি\s+না|বাদ\s+দাও|விடு|தெரியாது|వదిలేయి|తెలియదు|છોડો|ખબર\s+નથી|ಬಿಡಿ|ಗೊತ್ತಿಲ್ಲ|ഒഴിവാക്കൂ|അറിയില്ല|ਛੱਡੋ|ਪਤਾ\s+ਨਹੀਂ/iu;

/** "Skip", "pata nahi", "not yet": no answer to this one. */
export function saysSkip(text: string): boolean {
  return SKIP.test(text);
}

const CANCEL = /\b(cancel|stop|forget\s+it|leave\s+it|rehne\s+do|rahne\s+do|mat\s+karo|nahi\s+chahiye)\b|रहने\s+दो|मत\s+करो|नहीं\s+चाहिए|रद्द/iu;

/** "Cancel", "rehne do": stop adding. */
export function saysCancel(text: string): boolean {
  return CANCEL.test(text);
}

const CASE_WORD = /\b(?:case|mukadma|mukadama|matter)\b|केस|मुक़?दमा/iu;

/**
 * Both sides named inside a request ("can you add a case of Murugan vs Selvi
 * to my cases", "naya case jodo Murugan banam Selvi"): the words around the
 * names taken off, so the names alone are read.
 */
export function namesInRequest(text: string, read: (s: string) => { petitioner: string; respondent: string; court?: string } | null): ReturnType<typeof read> {
  // "banam", "viruddh" typed in Latin letters: versus.
  text = text.replace(/\b(?:banam|banaam|viruddh|virudh)\b/giu, "vs");
  const at = text.search(CASE_WORD);
  const after = at >= 0 ? text.slice(at).replace(CASE_WORD, "") : text;
  const core = (s: string) =>
    s
      .replace(/^\s*(?:of|for|named|called|between|ka|ki|ke|:|-)\s+/iu, "")
      .replace(/^\s*(?:add|jodo|jod\s+do|jodiye|daalo|dalo|banao|add\s+karo|जोड़ो|जोड़\s+दो|डालो)\s+/iu, "")
      .replace(/\s+(?:to|in|into|on)\s+(?:my\s+)?(?:cases|case\s+list|list)\b.*$/iu, "")
      .replace(/\s+(?:as\s+(?:a\s+)?(?:new\s+)?case|please|pls|plz|for\s+me|jodo|jod\s+do|add\s+karo|daalo|जोड़ो|जोड़\s+दो)\b.*$/iu, "")
      .replace(/[.?!।]+$/u, "")
      .trim();
  const before = at >= 0 ? text.slice(0, at).replace(/^.*?\b(?:add|jodo|register)\b\s*/iu, "").replace(/\s+(?:as\s+(?:a\s+)?(?:new\s+)?|ka\s+|ki\s+|का\s+|की\s+)?(?:a\s+)?(?:new\s+|naya\s+|नया\s+)?$/iu, "") : "";
  // The names alone first; the whole sentence only when they can't be cut out.
  for (const s of [core(after), core(before), text]) {
    const hit = s ? read(s) : null;
    if (hit) return hit;
  }
  return null;
}
