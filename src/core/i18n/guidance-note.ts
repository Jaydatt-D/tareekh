// The short note after any reply that gives guidance. Written by us, never by
// the model, so it is always there and always says the same thing: this is
// general advice, it may not fit their case exactly, and a free lawyer on 15100 can check it.

import type { Lang } from "@/core/domain/types";

const NOTE: Record<Lang, string> = {
  hi: "(यह सामान्य सलाह है, आपके केस पर पूरी तरह लागू न भी हो। मुफ़्त वकील इसे जाँच सकते हैं: 15100)",
  en: "(This is general advice and may not fit your case exactly. A free lawyer can check it: 15100)",
  mr: "(हा सर्वसाधारण सल्ला आहे, तुमच्या केसला पूर्णपणे लागू होईलच असे नाही. मोफत वकील तपासू शकतात: 15100)",
  bn: "(এটি সাধারণ পরামর্শ, আপনার মামলায় হুবহু না-ও খাটতে পারে। বিনামূল্যে উকিল এটি দেখে দিতে পারেন: 15100)",
  ta: "(இது பொதுவான ஆலோசனை, உங்கள் வழக்குக்கு அப்படியே பொருந்தாமலும் இருக்கலாம். இலவச வழக்கறிஞர் சரிபார்க்கலாம்: 15100)",
  te: "(ఇది సాధారణ సలహా, మీ కేసుకు పూర్తిగా సరిపోకపోవచ్చు. ఉచిత న్యాయవాది దీన్ని పరిశీలించగలరు: 15100)",
  gu: "(આ સામાન્ય સલાહ છે, તમારા કેસમાં પૂરેપૂરી લાગુ ન પણ પડે. મફત વકીલ તેને તપાસી શકે: 15100)",
  kn: "(ಇದು ಸಾಮಾನ್ಯ ಸಲಹೆ, ನಿಮ್ಮ ಪ್ರಕರಣಕ್ಕೆ ಸಂಪೂರ್ಣವಾಗಿ ಹೊಂದದಿರಬಹುದು. ಉಚಿತ ವಕೀಲರು ಇದನ್ನು ಪರಿಶೀಲಿಸಬಹುದು: 15100)",
  ml: "(ഇത് പൊതുവായ ഉപദേശമാണ്, നിങ്ങളുടെ കേസിന് പൂർണമായി ചേരണമെന്നില്ല. സൗജന്യ അഭിഭാഷകർക്ക് ഇത് പരിശോധിക്കാം: 15100)",
  pa: "(ਇਹ ਆਮ ਸਲਾਹ ਹੈ, ਤੁਹਾਡੇ ਕੇਸ 'ਤੇ ਪੂਰੀ ਤਰ੍ਹਾਂ ਲਾਗੂ ਨਾ ਵੀ ਹੋਵੇ। ਮੁਫ਼ਤ ਵਕੀਲ ਇਸ ਨੂੰ ਜਾਂਚ ਸਕਦਾ ਹੈ: 15100)",
};

/** For a reply written in Roman letters: Hindi gets Roman Hindi, others English. */
const ROMAN_HI = "(Yeh aam salah hai, aapke case par poori tarah laagu na bhi ho. Muft vakeel ise jaanch sakte hain: 15100)";

export function guidanceNote(lang: Lang, roman = false): string {
  if (roman && lang !== "en") return lang === "hi" ? ROMAN_HI : NOTE.en;
  return NOTE[lang] ?? NOTE.en;
}

const ALL = [...Object.values(NOTE), ROMAN_HI];

/**
 * The reply without the note, and the note on its own (no brackets), so it
 * can be shown small under the reply. A reply without it comes back as is.
 */
export function splitNote(text: string): { text: string; note?: string } {
  for (const n of ALL) {
    const i = text.indexOf(n);
    if (i < 0) continue;
    const rest = `${text.slice(0, i)} ${text.slice(i + n.length)}`.replace(/[ \t]+\n/g, "\n").replace(/[ \t]{2,}/g, " ").trim();
    return { text: rest, note: n.slice(1, -1) };
  }
  return { text };
}
