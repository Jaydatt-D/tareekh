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
