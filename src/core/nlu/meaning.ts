// The meaning match: a backup for sentences the rules don't recognise, used
// only when no chat model answered. A multilingual embedding of what the
// person said is compared with example sentences for each intent; the
// closest one counts only if it is clearly close. Pure: the vectors come in.
//
// The examples are mostly English, Hindi and Hinglish: the embedding model
// (bge-m3) places the same meaning in other languages close by, so "அடுத்த
// தேதி எப்போது" lands near "when is my next date".

import type { Intent } from "@/core/domain/types";

/** Intents worth catching when the rules fall back to a case search. */
export const MEANING_EXAMPLES: { intent: Intent; say: string[] }[] = [
  { intent: "greet", say: ["hello", "hi there", "namaste", "good morning", "नमस्ते", "हैलो जी"] },
  { intent: "help", say: ["what can you do?", "how do I use this?", "what are you?", "tum kya kya kar sakte ho", "तुम क्या कर सकते हो", "मदद चाहिए, कैसे इस्तेमाल करूं"] },
  { intent: "ask_next_date", say: ["when is my next hearing date?", "when do I have to go to court next?", "agli tareekh kab hai", "अगली पेशी कब है", "next date kya mili"] },
  { intent: "ask_last", say: ["what happened at the last hearing?", "what did the judge say last time?", "pichhli peshi mein kya hua", "पिछली सुनवाई में क्या हुआ"] },
  { intent: "ask_next_step", say: ["what happens next in my case?", "what is the next step?", "ab aage kya hoga", "आगे क्या होगा मेरे केस में"] },
  { intent: "explain_order", say: ["explain the judge's order", "what does the order say?", "order ka matlab samjhao", "आदेश में क्या लिखा है"] },
  { intent: "remind", say: ["remind me before the hearing", "send me a reminder", "mujhe yaad dila dena", "सुनवाई से पहले याद दिलाना"] },
  { intent: "hearing_day", say: ["what should I bring to court?", "what do I do on the hearing day?", "court mein kya le jana hai", "सुनवाई के दिन क्या करना है"] },
  { intent: "advice", say: ["what should I do now, should I settle?", "will I win this case?", "kya mujhe samjhauta kar lena chahiye", "मुझे क्या करना चाहिए, क्या मैं जीतूंगा"] },
  { intent: "legal_help", say: ["I need a free lawyer", "I can't afford a lawyer", "muft vakil chahiye", "मुझे मुफ्त वकील चाहिए"] },
  { intent: "ask_journey", say: ["how long will my case take?", "how far along is my case?", "case kab tak chalega", "मेरा केस कितना आगे बढ़ा"] },
  { intent: "history", say: ["show my old cases", "which cases did I ask about?", "mere purane case dikhao", "मेरे पुराने केस"] },
  { intent: "stop_reminders", say: ["stop sending me reminders", "don't message me anymore", "reminder band karo", "याद दिलाना बंद करो"] },
  { intent: "start_over", say: ["start again", "a different case", "naya case dekhna hai", "दूसरा केस देखना है"] },
  { intent: "repeat", say: ["say that again", "I didn't hear you", "phir se boliye", "फिर से बोलिए"] },
  { intent: "case_query", say: ["my land case in Patna civil court against Shyam Lal", "Ramesh Patel versus Suresh Shah, Ahmedabad", "mera zameen ka case hai Pune mein", "मेरा केस राम प्रसाद बनाम श्याम लाल है"] },
];

/** Every example sentence, in a fixed order, with its intent. */
export const MEANING_SENTENCES: { intent: Intent; text: string }[] = MEANING_EXAMPLES.flatMap((e) => e.say.map((text) => ({ intent: e.intent, text })));

export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/** Close enough to count, and clearly closer than the next intent. */
export const MEANING_MIN = 0.62;
export const MEANING_MARGIN = 0.04;

/**
 * The intent whose examples are closest to `v`, if it is close and clearly
 * ahead of the runner-up; null otherwise. A case search is returned as null:
 * the rules already fell back to it.
 */
export function closestIntent(v: number[], examples: { intent: Intent; vector: number[] }[]): { intent: Intent; score: number } | null {
  const best = new Map<Intent, number>();
  for (const e of examples) {
    const s = cosine(v, e.vector);
    if (s > (best.get(e.intent) ?? -1)) best.set(e.intent, s);
  }
  const ranked = [...best.entries()].sort((a, b) => b[1] - a[1]);
  const [top, second] = ranked;
  if (!top || top[1] < MEANING_MIN) return null;
  if (second && top[1] - second[1] < MEANING_MARGIN) return null;
  if (top[0] === "case_query") return null;
  return { intent: top[0], score: top[1] };
}
