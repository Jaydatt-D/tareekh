// "Who is my lawyer?": the lawyer the person linked to this case in Tareekh
// (with a code from the case page), said before what the court record lists.

import type { Lang } from "@/core/domain/types";

export const YOUR_LAWYER_WORDS: Record<Lang, { yours: (names: string) => string }> = {
  en: { yours: (n) => `Your lawyer for this case is ${n}. They follow it with you in Tareekh.` },
  hi: { yours: (n) => `इस केस में आपके वकील ${n} हैं। वे तारीख़ में आपके साथ यह केस देखते हैं।` },
  bn: { yours: (n) => `এই মামলায় আপনার উকিল ${n}। তিনি তারীখে আপনার সঙ্গে মামলাটি দেখেন।` },
  ta: { yours: (n) => `இந்த வழக்கில் உங்கள் வழக்கறிஞர் ${n}. அவர் தாரீக்கில் உங்களுடன் இந்த வழக்கைப் பின்தொடர்கிறார்.` },
  mr: { yours: (n) => `या केसमध्ये तुमचे वकील ${n} आहेत. ते तारीखमध्ये तुमच्यासोबत ही केस पाहतात.` },
  te: { yours: (n) => `ఈ కేసులో మీ లాయర్ ${n}. వారు తారీఖ్‌లో మీతో ఈ కేసును చూస్తున్నారు.` },
  gu: { yours: (n) => `આ કેસમાં તમારા વકીલ ${n} છે. તેઓ તારીખમાં તમારી સાથે આ કેસ જુએ છે.` },
  kn: { yours: (n) => `ಈ ಪ್ರಕರಣದಲ್ಲಿ ನಿಮ್ಮ ವಕೀಲರು ${n}. ಅವರು ತಾರೀಖ್‌ನಲ್ಲಿ ನಿಮ್ಮೊಂದಿಗೆ ಈ ಪ್ರಕರಣವನ್ನು ನೋಡುತ್ತಾರೆ.` },
  ml: { yours: (n) => `ഈ കേസിൽ നിങ്ങളുടെ വക്കീൽ ${n} ആണ്. അവർ താരീഖിൽ നിങ്ങളോടൊപ്പം ഈ കേസ് നോക്കുന്നു.` },
  pa: { yours: (n) => `ਇਸ ਕੇਸ ਵਿੱਚ ਤੁਹਾਡੇ ਵਕੀਲ ${n} ਹਨ। ਉਹ ਤਾਰੀਖ਼ ਵਿੱਚ ਤੁਹਾਡੇ ਨਾਲ ਇਹ ਕੇਸ ਦੇਖਦੇ ਹਨ।` },
};
