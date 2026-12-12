// "A vs B, Gaya civil court" → the two parties and the court, in any of the
// ten languages' words for "versus". Used to keep a case the court records
// don't have yet, as the person described it.

import { withoutLeadingNo } from "@/core/nlu/asks";

const VERSUS = /\s+(?:vs\.?|v\/s\.?|v\.|versus|बनाम|विरुद्ध|विरूद्ध|विरोधात|বনাম|বিরুদ্ধে|எதிர்|వర్సెస్|వర్సస్|విరుద్ధంగా|વિરુદ્ધ|ವಿರುದ್ಧ|എതിരെ|ਬਨਾਮ|ਵਿਰੁੱਧ)\s+/i;
const COURT_WORD = /court|न्यायालय|कोर्ट|अदालत|न्यायालय|আদালত|நீதிமன்ற|న్యాయస్థాన|కోర్టు|કોર્ટ|ન્યાયાલય|ನ್ಯಾಯಾಲಯ|ಕೋರ್ಟ್|കോടതി|ਅਦਾਲਤ/i;
const FILLER = /^(my|mera|meri|mere|मेरा|मेरी|मेरे|case|केस|is|of|the|का|की|है|hai|ka|ki)$/i;

const words = (s: string) => s.replace(/[^\p{L}\p{N}\p{M}\s.'-]/gu, " ").trim().split(/\s+/).filter(Boolean);

// A question about the law ("What happens in State vs accused…?") isn't a case.
const QUESTION = /[?？]|^\s*(what|how|why|when|which|who|is|are|can|could|should|does|do|will|would|kya|kaise|kyon|kyu|kab|क्या|कैसे|क्यों|कब|कौन|काय|कसे|কী|কেন|কিভাবে|என்ன|எப்படி|ఏమి|ఎలా|શું|કેમ|ಏನು|ಹೇಗೆ|എന്ത്|എങ്ങനെ|ਕੀ|ਕਿਵੇਂ)\b/iu;

export function partiesFrom(said: string): { petitioner: string; respondent: string; court?: string } | null {
  // "Nahi, Ramesh Patel versus Mahesh Shah": the "no" is not a name.
  const text = withoutLeadingNo(said);
  if (QUESTION.test(text)) return null;
  const [left, ...rest] = text.split(VERSUS);
  if (!rest.length) return null;
  const right = rest.join(" ");
  // The petitioner: the last few words before "vs", without "my case is".
  const leftWords = words(left).filter((w) => !FILLER.test(w));
  // A name is a few words; a long run before "vs" is a sentence, not a party.
  if (leftWords.length > 4) return null;
  const before = leftWords;
  // The respondent: up to the first comma (or "in"/"at"), a few words.
  const [head, ...tail] = right.split(/[,;।]|\s+(?:in|at|mein|में)\s+/i);
  const after = words(head).filter((w) => !FILLER.test(w)).slice(0, 4);
  if (!before.length || !after.length) return null;
  const courtPart = tail.join(" ").trim();
  const court = courtPart && COURT_WORD.test(courtPart) ? words(courtPart).join(" ") : undefined;
  return { petitioner: before.join(" "), respondent: after.join(" "), ...(court ? { court } : {}) };
}
