// The short note after any reply that gives guidance. Written by us, never by
// the model, so it is always there and always says the same thing: this is
// general, it may not be exact, and free legal aid is on 15100.

import type { Lang } from "@/core/domain/types";

const NOTE: Record<Lang, string> = {
  hi: "(यह सामान्य जानकारी है, ग़लत भी हो सकती है। अपने केस के लिए मुफ़्त क़ानूनी मदद: 15100)",
  en: "(This is general information and may not be exact. For your own case, free legal aid: 15100)",
  mr: "(ही सामान्य माहिती आहे, चुकीची असू शकते. तुमच्या केससाठी मोफत कायदेशीर मदत: 15100)",
  bn: "(এটি সাধারণ তথ্য, ভুলও হতে পারে। আপনার মামলার জন্য বিনামূল্যে আইনি সাহায্য: 15100)",
  ta: "(இது பொதுவான தகவல், தவறாகவும் இருக்கலாம். உங்கள் வழக்குக்கு இலவச சட்ட உதவி: 15100)",
  te: "(ఇది సాధారణ సమాచారం, తప్పు కూడా కావచ్చు. మీ కేసు కోసం ఉచిత న్యాయ సహాయం: 15100)",
  gu: "(આ સામાન્ય માહિતી છે, ખોટી પણ હોઈ શકે. તમારા કેસ માટે મફત કાનૂની મદદ: 15100)",
  kn: "(ಇದು ಸಾಮಾನ್ಯ ಮಾಹಿತಿ, ತಪ್ಪಾಗಿರಲೂಬಹುದು. ನಿಮ್ಮ ಪ್ರಕರಣಕ್ಕೆ ಉಚಿತ ಕಾನೂನು ನೆರವು: 15100)",
  ml: "(ഇത് പൊതുവായ വിവരമാണ്, തെറ്റാകാനും സാധ്യതയുണ്ട്. നിങ്ങളുടെ കേസിന് സൗജന്യ നിയമസഹായം: 15100)",
  pa: "(ਇਹ ਆਮ ਜਾਣਕਾਰੀ ਹੈ, ਗ਼ਲਤ ਵੀ ਹੋ ਸਕਦੀ ਹੈ। ਆਪਣੇ ਕੇਸ ਲਈ ਮੁਫ਼ਤ ਕਾਨੂੰਨੀ ਮਦਦ: 15100)",
};

/** For a reply written in Roman letters: Hindi gets Roman Hindi, others English. */
const ROMAN_HI = "(Yeh aam jaankari hai, galat bhi ho sakti hai. Apne case ke liye muft kanooni madad: 15100)";

export function guidanceNote(lang: Lang, roman = false): string {
  if (roman && lang !== "en") return lang === "hi" ? ROMAN_HI : NOTE.en;
  return NOTE[lang] ?? NOTE.en;
}
