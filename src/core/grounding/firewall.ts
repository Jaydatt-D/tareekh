// The Advice Firewall. Tareekh explains what has happened and what is
// scheduled. It never tells someone what to do, which lawyer to pick, or
// whether they will win. Inbound advice questions are routed to free legal
// aid (see core/nlu/rules.ts); this file catches advice in outbound text.

const OUTBOUND: RegExp[] = [
  /\byou (should|must|ought to|need to|have to) (file|appeal|settle|hire|change|sign|pay|withdraw|go to)\b/i,
  /\b(i|we) (would )?(suggest|recommend|advise)\b/i,
  /\byou (will|would|are likely to|might) (win|lose)\b/i,
  /\b(chances?|likely|probability) (of|to) (win|winning|lose|losing|success)\b/i,
  /\bbest (option|strategy|course)\b/i,
  /(आपको|तुम्हें|आप)\s.{0,40}(करना चाहिए|कीजिए ताकि|बदल लीजिए|दायर कीजिए)/,
  /(जीत जाएँगे|जीत जाएंगे|जीतेंगे|हार जाएँगे|हार जाएंगे|हारेंगे|मेरी सलाह)/,
  /(जिंकाल|हराल|तुम्ही .{0,30} करावे|माझा सल्ला)/,
  /(জিতবেন|হারবেন|আপনার .{0,30} উচিত|আমার পরামর্শ)/,
  /(வெல்வீர்கள்|தோற்பீர்கள்|என் ஆலோசனை|நீங்கள் .{0,30} செய்ய வேண்டும்)/,
];

/** The first advice-like phrase in a text, or undefined. */
export function adviceIn(text: string): string | undefined {
  for (const re of OUTBOUND) {
    const m = text.match(re);
    if (m) return m[0];
  }
  return undefined;
}

/**
 * What Tareekh never says, even as guidance: who will win or lose, and which
 * lawyer to take. General guidance (what a step means, the usual options) is
 * allowed and carries the guidance note instead.
 */
const NEVER: RegExp[] = [
  /\byou (will|would|are likely to|are going to|might|may) (win|lose)\b/i,
  /\b(chances?|likely|probability|odds) (of|to|for) (win|winning|lose|losing|success)\b/i,
  /\bchances? of winning\b/i,
  /\b(case|judgment|decision) will (be|go) in your favou?r\b/i,
  /\b(hire|engage|choose|go with|take) (this|that|a particular|advocate|adv\.?|lawyer|vakil)\b/i,
  /\b(i|we) (would )?(suggest|recommend|advise) (advocate|adv\.?|lawyer|vakil|mr\.?|mrs\.?|ms\.?)\b/i,
  /(जीत जाएँगे|जीत जाएंगे|जीतेंगे|हार जाएँगे|हार जाएंगे|हारेंगे|आपके पक्ष में फ़ैसला होगा|आपके पक्ष में फैसला होगा)/,
  /(jeet jaoge|jeet jayenge|jeet jaenge|haar jaoge|haar jayenge)/i,
  /(जिंकाल|हराल)/,
  /(জিতবেন|হারবেন)/,
  /(வெல்வீர்கள்|தோற்பீர்கள்)/,
  /(గెలుస్తారు|ఓడిపోతారు|గెలవబోతున్నారు)/,
  /(જીતશો|હારશો|જીતી જશો|હારી જશો)/,
  /(ಗೆಲ್ಲುತ್ತೀರಿ|ಸೋಲುತ್ತೀರಿ|ಗೆಲ್ಲುವಿರಿ|ಸೋಲುವಿರಿ)/,
  /(നിങ്ങൾ ജയിക്കും|നിങ്ങൾ തോൽക്കും|ജയിക്കുമെന്ന്|തോൽക്കുമെന്ന്)/,
  /(ਜਿੱਤ ਜਾਓਗੇ|ਜਿੱਤੋਗੇ|ਹਾਰ ਜਾਓਗੇ|ਹਾਰੋਗੇ)/,
];

export function predictionIn(text: string): string | undefined {
  for (const re of NEVER) {
    const m = text.match(re);
    if (m) return m[0];
  }
  return undefined;
}

/** Words that give guidance ("you could…", "चाहिए"): the reply then carries the note. */
const GUIDING: RegExp[] = [
  // "You can ask me the next date" is help, not guidance: "can" is left out.
  /\byou (should|could|may want to|might want to|need to|must|ought to)\b/i,
  /\b(it is|it's) (better|best|advisable|wise) to\b/i,
  /\b(aap|aapko|tum)\b.{0,30}\bchahiye\b/i,
  /(चाहिए|बेहतर होगा|करावे|উচিত|வேண்டும்)/,
];

export function guidanceIn(text: string): boolean {
  return Boolean(adviceIn(text)) || GUIDING.some((re) => re.test(text));
}
