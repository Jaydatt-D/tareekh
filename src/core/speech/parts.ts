// Long replies are voiced in two parts, so the first sentence can be heard
// while the rest is still being made.

const MIN_FIRST = 20;
const MIN_REST = 40;

/** [first sentence(s), rest], or null when the text is too short to be worth splitting. */
export function splitForSpeech(text: string): [string, string] | null {
  const clean = text.trim();
  // A full stop ends a sentence only before a space, and not after an initial ("T. S.").
  for (const m of clean.matchAll(/[।?!]\s+|(?<![\s.][A-Z]|^[A-Z])\.\s+/g)) {
    const at = m.index + m[0].length;
    if (at < MIN_FIRST) continue;
    if (clean.length - at < MIN_REST) return null;
    return [clean.slice(0, at).trim(), clean.slice(at)];
  }
  return null;
}
